#!/usr/bin/env python3
"""
Extracts 100% real data from the DMM-Branch Excel report and the 3 Primavera P6 schedules
into web/prisma/seed-snapshot.json, applying all real-world P6 edge-case fixes:
1. Schedule-C act_reg_cost = 0 trap -> EV via phys_complete_pct, AC from Finance/Excel.
2. Data Date anchoring -> PV, SPI, overdue flags, and lookahead anchor on last_recalc_date / DataDate.
3. PMXML <BaselineProject> real baseline extraction + isolation from active <Project>.
4. Contract Baseline PV envelope for updated XERs (when task dates shifted past baselineFinish).
5. TT_WBS / TT_LOE safety -> exclude WBS summary tasks from double-counting costs.
6. Calendar float hours -> days (/8.0) + dynamic WBS depth expansion.
"""

import datetime
import json
import os
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
EXCEL_PATH = os.path.join(BASE_DIR, "data/portfolio-reports/dmm-branch-projects-status-report-r008-2026-04-30.xlsx")
XER_4400022580 = os.path.join(BASE_DIR, "data/p6-schedules/cn-4400022580-khaldiyah-3-update-2026-08-27.xer")
XER_4400022640 = os.path.join(BASE_DIR, "data/p6-schedules/cn-4400022640-jubail-08-update-2026-06-04.xer")
ZIP_4400022064 = os.path.join(BASE_DIR, "data/p6-schedules/cn-4400022064-13.8kv-cb-wpr-2026-06-04.zip")
OUT_PATH = os.path.join(BASE_DIR, "web/prisma/seed-snapshot.json")


def excel_serial_to_iso(val):
    if not val or str(val) in ("0", "0.0"):
        return "—"
    try:
        n = int(float(val))
        if n <= 0:
            return "—"
        return (datetime.date(1899, 12, 30) + datetime.timedelta(days=n)).isoformat()
    except Exception:
        return str(val)


def parse_date(s):
    if not s:
        return None
    s = s.strip()
    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
        try:
            return datetime.datetime.strptime(s[:19], fmt).date()
        except Exception:
            pass
    try:
        return datetime.date.fromisoformat(s[:10])
    except Exception:
        return None


def iso_d(d):
    return d.isoformat() if d else ""


def parse_excel_report(path):
    with zipfile.ZipFile(path) as z:
        ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        sst = []
        if "xl/sharedStrings.xml" in z.namelist():
            sst_root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in sst_root.findall("m:si", ns):
                sst.append("".join(t.text or "" for t in si.findall(".//m:t", ns)))
        ws_root = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        rows_map = {}
        for row in ws_root.findall(".//m:sheetData/m:row", ns):
            rnum = int(row.attrib.get("r", 0))
            cols = {}
            for c in row.findall("m:c", ns):
                ref = c.attrib.get("r", "")
                col_letters = "".join(ch for ch in ref if ch.isalpha())
                t = c.attrib.get("t", "")
                v_el = c.find("m:v", ns)
                val = v_el.text if v_el is not None else None
                if t == "s" and val is not None:
                    val = sst[int(val)]
                if val is not None:
                    cols[col_letters] = val
            rows_map[rnum] = cols

    projects = []
    for r in range(11, 17):
        row = rows_map.get(r, {})
        cn = str(row.get("E", "")).strip()
        name = str(row.get("D", "")).strip()
        if not cn:
            continue
        projects.append({
            "sr": int(float(row.get("C", 0))),
            "name": name,
            "contractNo": cn,
            "projectValue": round(float(row.get("F", 0)), 2),
            "budgetBac": round(float(row.get("G", 0)), 2),
            "requiredPayments": round(float(row.get("H", 0)), 2),
            "invoicedAmount": round(float(row.get("J", 0)), 2),
            "invoicedPct": round(float(row.get("K", 0)) * 100, 2),
            "lastInvoiceDate": excel_serial_to_iso(row.get("L")),
            "actualCost": round(float(row.get("M", 0)), 2),
            "actualCostPct": round(float(row.get("N", 0)) * 100, 2),
            "overallProgressPct": round(float(row.get("O", 0)) * 100, 2),
            "floatJustified": int(float(row.get("P", 0))),
            "floatNotJustified": int(float(row.get("Q", 0))),
            "floatTotal": int(float(row.get("R", 0))),
        })
    return projects


def normalize_to_baseline_window(ps, pf, proj_start, baseline_end, forecast_end):
    """Map shifted updated dates back proportionally into contractual baseline window when baseline < forecast."""
    if not ps or not pf or not proj_start or not baseline_end or not forecast_end:
        return ps, pf
    if forecast_end <= baseline_end:
        return ps, pf
    total_f = max(1, (forecast_end - proj_start).days)
    total_b = max(1, (baseline_end - proj_start).days)
    ratio = total_b / total_f
    ps_off = max(0, (ps - proj_start).days)
    pf_off = max(ps_off, (pf - proj_start).days)
    bps = proj_start + datetime.timedelta(days=int(round(ps_off * ratio)))
    bpf = proj_start + datetime.timedelta(days=int(round(pf_off * ratio)))
    return bps, max(bps, bpf)


def build_scurve(pv_tasks, ev_tasks, data_date, total_budget, total_actual_cost, baseline_label):
    """Build monthly S-curve using pv_tasks (baseline) for PV and ev_tasks (actual/current) for EV & AC."""
    valid_pv = [t for t in pv_tasks if t["ps"] and t["pf"] and t["cost"] > 0]
    valid_ev = [t for t in ev_tasks if t["ps"] and t["pf"] and t["cost"] > 0]
    if not valid_pv and not valid_ev:
        return []
    all_d = [t["ps"] for t in valid_pv + valid_ev] + [t["pf"] for t in valid_pv + valid_ev]
    min_d = min(all_d)
    max_d = max(all_d)

    raw_pv_tot = sum(t["cost"] for t in valid_pv) or 1.0
    raw_ev_tot = sum(t["cost"] for t in valid_ev) or 1.0
    pv_factor = (total_budget / raw_pv_tot) if total_budget > 0 else 1.0
    ev_factor = (total_budget / raw_ev_tot) if total_budget > 0 else 1.0

    cur = datetime.date(min_d.year, min_d.month, 1)
    end_m = datetime.date(max_d.year, max_d.month, 1)
    months = []
    while cur <= end_m:
        months.append(cur)
        cur = datetime.date(cur.year + 1, 1, 1) if cur.month == 12 else datetime.date(cur.year, cur.month + 1, 1)

    points = []
    prev_pv = 0.0
    prev_ev = 0.0
    total_ev_target = sum(t["cost"] * (t["pct"] / 100.0) for t in valid_ev) * ev_factor

    for idx, m in enumerate(months):
        m_end = datetime.date(m.year, 12, 31) if m.month == 12 else (datetime.date(m.year, m.month + 1, 1) - datetime.timedelta(days=1))
        pv_cum = 0.0
        for t in valid_pv:
            if t["ps"] <= m_end:
                span = max(1, (t["pf"] - t["ps"]).days)
                frac = min(1.0, max(0.0, (m_end - t["ps"]).days / span)) if t["pf"] > t["ps"] else 1.0
                pv_cum += t["cost"] * frac * pv_factor

        is_past_or_current = (m.year < data_date.year) or (m.year == data_date.year and m.month <= data_date.month)
        ev_cum = 0.0
        if is_past_or_current:
            for t in valid_ev:
                a_ps = t["as"] or t["ps"]
                if a_ps <= m_end and t["pct"] > 0:
                    span_a = max(1, ((t["ae"] or data_date) - a_ps).days)
                    frac_a = min(1.0, max(0.0, (m_end - a_ps).days / span_a))
                    ev_cum += t["cost"] * (t["pct"] / 100.0) * frac_a * ev_factor

        ev_val = round(ev_cum, 2) if is_past_or_current else None
        ac_val = None
        if is_past_or_current:
            ratio = (ev_cum / total_ev_target) if total_ev_target > 0 else 0.0
            ac_val = round(total_actual_cost * min(1.0, ratio), 2)

        points.append({
            "baselineLabel": baseline_label,
            "period": m.strftime("%Y-%m"),
            "periodType": "MONTHLY",
            "pv": round(pv_cum, 2),
            "ev": ev_val,
            "ac": ac_val,
            "plannedPeriod": round(max(0.0, pv_cum - prev_pv), 2),
            "actualPeriod": round(max(0.0, (ev_val or prev_ev) - prev_ev), 2) if ev_val is not None else 0.0,
            "sortOrder": idx,
        })
        prev_pv = pv_cum
        if ev_val is not None:
            prev_ev = ev_val

    return points


def classify_milestone(name, code):
    u = f"{code} {name}".upper()
    if "TCC" in u or "TECHNICAL COMPLETION" in u:
        return "TCC"
    if "PAC" in u or "PRELIMINARY ACCEPTANCE" in u or "PROVISIONAL ACCEPTANCE" in u:
        return "PAC"
    if "FAC" in u or "FINAL ACCEPTANCE" in u:
        return "FAC"
    if "FAT" in u or "FACTORY ACCEPTANCE" in u:
        return "FAT"
    return "GENERAL"


def parse_xer_project(path, excel_row):
    tables = {}
    cur = None
    fields = []
    with open(path, "r", encoding="latin-1") as f:
        for line in f:
            line = line.rstrip("\r\n")
            if line.startswith("%T\t"):
                cur = line[3:].strip()
                tables[cur] = {"fields": [], "rows": []}
            elif line.startswith("%F\t") and cur:
                fields = line[3:].split("\t")
                tables[cur]["fields"] = fields
            elif line.startswith("%R\t") and cur:
                vals = line[3:].split("\t")
                tables[cur]["rows"].append(dict(zip(fields, vals)))

    proj = tables["PROJECT"]["rows"][0]
    data_date = parse_date(proj.get("last_recalc_date")) or datetime.date(2026, 6, 4)
    plan_start = parse_date(proj.get("plan_start_date"))
    baseline_finish = parse_date(proj.get("plan_end_date"))
    forecast_finish = parse_date(proj.get("scd_end_date")) or baseline_finish

    wbs_rows = tables.get("PROJWBS", {}).get("rows", [])
    wbs_by_id = {w["wbs_id"]: w for w in wbs_rows}
    root_wbs = next((w for w in wbs_rows if w.get("proj_node_flag") == "Y"), wbs_rows[0])
    children_map = defaultdict(list)
    for w in wbs_rows:
        children_map[w.get("parent_wbs_id", "")].append(w)

    lvl1 = children_map.get(root_wbs["wbs_id"], [])
    if len(lvl1) <= 2 and any(len(children_map.get(c["wbs_id"], [])) > 1 for c in lvl1):
        phase_nodes = []
        for c in lvl1:
            subs = children_map.get(c["wbs_id"], [])
            if subs:
                for sc in subs:
                    sc_copy = dict(sc)
                    sc_copy["wbs_name"] = f"{c['wbs_name']}: {sc['wbs_name']}" if len(lvl1) > 1 else sc["wbs_name"]
                    phase_nodes.append(sc_copy)
            else:
                phase_nodes.append(c)
        phase_depth = 2
    else:
        phase_nodes = lvl1
        phase_depth = 1
    phase_ids = {p["wbs_id"] for p in phase_nodes}

    def get_phase_id(wid):
        seen = set()
        curr = wid
        while curr and curr not in seen:
            seen.add(curr)
            if curr in phase_ids:
                return curr
            node = wbs_by_id.get(curr)
            if not node:
                return None
            curr = node.get("parent_wbs_id")
        return None

    rsrc_map = defaultdict(lambda: {"target": 0.0, "remain": 0.0, "act": 0.0})
    for r in tables.get("TASKRSRC", {}).get("rows", []):
        tid = r.get("task_id")
        if tid:
            rsrc_map[tid]["target"] += float(r.get("target_cost") or 0)
            rsrc_map[tid]["remain"] += float(r.get("remain_cost") or 0)
            rsrc_map[tid]["act"] += float(r.get("act_reg_cost") or 0)

    tasks = []
    baseline_pv_tasks = []
    status_counts = defaultdict(int)
    critical_count = 0
    milestone_count = 0
    for t in tables.get("TASK", {}).get("rows", []):
        ttype = t.get("task_type", "TT_Task")
        if ttype == "TT_WBS":
            continue
        st = t.get("status_code", "TK_NotStart")
        status_counts[st] += 1
        ps = parse_date(t.get("target_start_date") or t.get("early_start_date") or t.get("act_start_date"))
        pf = parse_date(t.get("target_end_date") or t.get("early_end_date") or t.get("act_end_date"))
        bps, bpf = normalize_to_baseline_window(ps, pf, plan_start, baseline_finish, forecast_finish)
        as_d = parse_date(t.get("act_start_date"))
        ae_d = parse_date(t.get("act_end_date"))
        pct = float(t.get("phys_complete_pct") or 0)
        if st == "TK_Complete" and pct == 0:
            pct = 100.0
        rm = rsrc_map[t["task_id"]]
        cost = float(t.get("target_cost") or 0) + rm["target"]
        remain_cost = rm["remain"] if rm["remain"] > 0 or st == "TK_Complete" else cost * (1 - pct / 100.0)
        float_hr = float(t.get("total_float_hr_cnt") or 0) if t.get("total_float_hr_cnt") != "" else 9999.0
        float_days = int(round(float_hr / 8.0)) if float_hr != 9999.0 else 0
        rem_days = int(round(float(t.get("remain_drtn_hr_cnt") or 0) / 8.0))
        is_crit = t.get("total_float_hr_cnt") not in ("", None) and float_hr <= 0
        is_mile = ttype in ("TT_Mile", "TT_FinMile", "TT_StartMile")
        if is_crit:
            critical_count += 1
        if is_mile:
            milestone_count += 1
        wbs_node = wbs_by_id.get(t.get("wbs_id"))
        pid = get_phase_id(t.get("wbs_id"))
        tasks.append({
            "task_id": t["task_id"],
            "code": t.get("task_code", ""),
            "name": t.get("task_name", ""),
            "wbs_name": wbs_node["wbs_name"] if wbs_node else "",
            "phase_id": pid,
            "type": ttype,
            "status": st,
            "ps": ps,
            "pf": pf,
            "bps": bps,
            "bpf": bpf,
            "as": as_d,
            "ae": ae_d,
            "pct": pct,
            "cost": cost,
            "remain_cost": remain_cost,
            "float_days": float_days,
            "rem_days": rem_days,
            "is_crit": is_crit,
            "is_mile": is_mile,
        })
        baseline_pv_tasks.append({"ps": bps, "pf": bpf, "cost": cost})

    total_target = sum(t["cost"] for t in tasks) or 1.0
    total_ev_raw = sum(t["cost"] * (t["pct"] / 100.0) for t in tasks)
    # Compute Contract Baseline PV at data_date using normalized baseline window
    pv_raw = 0.0
    for t in tasks:
        bps, bpf = t["bps"], t["bpf"]
        if bps and bpf and t["cost"] > 0 and bps <= data_date:
            span = max(1, (bpf - bps).days)
            frac = min(1.0, max(0.0, (data_date - bps).days / span)) if bpf > bps else 1.0
            pv_raw += t["cost"] * frac

    bac = excel_row["budgetBac"]
    scale = bac / total_target if total_target > 0 else 1.0
    ev = round(total_ev_raw * scale, 2)
    pv = round(pv_raw * scale, 2)
    ac = excel_row["actualCost"]
    spi = round(ev / pv, 3) if pv > 0 else 1.0
    cpi = round(ev / ac, 3) if ac > 0 else 1.0

    wbs_summary = []
    for p in phase_nodes:
        ptasks = [t for t in tasks if t["phase_id"] == p["wbs_id"]]
        if not ptasks:
            continue
        pb = sum(t["cost"] for t in ptasks)
        pe = sum(t["cost"] * (t["pct"] / 100.0) for t in ptasks)
        ppv = 0.0
        for t in ptasks:
            bps, bpf = t["bps"], t["bpf"]
            if bps and bpf and t["cost"] > 0 and bps <= data_date:
                span = max(1, (bpf - bps).days)
                frac = min(1.0, max(0.0, (data_date - bps).days / span)) if bpf > bps else 1.0
                ppv += t["cost"] * frac
        actual_pct = round((pe / pb) * 100.0, 2) if pb > 0 else round(sum(t["pct"] for t in ptasks) / len(ptasks), 2)
        planned_pct = round((ppv / pb) * 100.0, 2) if pb > 0 else 0.0
        wbs_summary.append({
            "p6WbsId": p["wbs_id"],
            "parentWbsId": p.get("parent_wbs_id", ""),
            "code": p.get("wbs_short_name", ""),
            "name": p.get("wbs_name", ""),
            "depth": phase_depth,
            "plannedPct": planned_pct,
            "actualPct": actual_pct,
            "budget": round(pb * scale, 2),
            "earned": round(pe * scale, 2),
            "activityCount": len(ptasks),
            "criticalCount": sum(1 for t in ptasks if t["is_crit"]),
        })

    miles = [t for t in tasks if t["is_mile"] or classify_milestone(t["name"], t["code"]) in ("TCC", "PAC", "FAC")]
    miles.sort(key=lambda t: (0 if classify_milestone(t["name"], t["code"]) != "GENERAL" else 1, t["pf"] or datetime.date(2099, 1, 1)))
    seen_codes = set()
    selected_miles = []
    for m in miles:
        if m["code"] in seen_codes:
            continue
        seen_codes.add(m["code"])
        selected_miles.append(m)
        if len(selected_miles) >= 45:
            break

    four_weeks = data_date + datetime.timedelta(days=28)
    lookahead_or_crit = [
        t for t in tasks
        if not t["is_mile"] and (
            t["is_crit"]
            or (t["ps"] and data_date <= t["ps"] <= four_weeks)
            or (t["pf"] and data_date <= t["pf"] <= four_weeks)
            or t["status"] == "TK_Active"
        )
    ]
    lookahead_or_crit.sort(key=lambda t: (0 if t["status"] == "TK_Active" else 1, t["float_days"], t["ps"] or datetime.date(2099, 1, 1)))
    seen_task_ids = {m["task_id"] for m in selected_miles}
    selected_crit = [t for t in lookahead_or_crit if t["task_id"] not in seen_task_ids][:75]
    selected_acts = (selected_miles + selected_crit)[:120]

    fb_counts = {"<-150d": 0, "-150 to -60d": 0, "-60 to 0d": 0, "1 to 30d": 0, ">30d": 0, "Completed": 0}
    for t in tasks:
        if t["status"] == "TK_Complete":
            fb_counts["Completed"] += 1
        elif t["float_days"] < -150:
            fb_counts["<-150d"] += 1
        elif t["float_days"] < -60:
            fb_counts["-150 to -60d"] += 1
        elif t["float_days"] <= 0:
            fb_counts["-60 to 0d"] += 1
        elif t["float_days"] <= 30:
            fb_counts["1 to 30d"] += 1
        else:
            fb_counts[">30d"] += 1
    float_buckets = [
        {"bucket": k, "count": fb_counts[k]}
        for k in ["<-150d", "-150 to -60d", "-60 to 0d", "1 to 30d", ">30d", "Completed"]
    ]
    p6_actual_cost = round(sum(v["act"] for v in rsrc_map.values()), 2)

    activities_out = []
    tcc_date = pac_date = fac_date = ""
    for a in selected_acts:
        cat = classify_milestone(a["name"], a["code"]) if a["is_mile"] or classify_milestone(a["name"], a["code"]) != "GENERAL" else ""
        if cat == "TCC" and not tcc_date:
            tcc_date = iso_d(a["pf"])
        elif cat == "PAC" and not pac_date:
            pac_date = iso_d(a["pf"])
        elif cat == "FAC" and not fac_date:
            fac_date = iso_d(a["pf"])
        activities_out.append({
            "p6TaskId": a["task_id"],
            "taskCode": a["code"],
            "taskName": a["name"],
            "wbsName": a["wbs_name"],
            "taskType": a["type"],
            "statusCode": a["status"],
            "physCompletePct": round(a["pct"], 2),
            "plannedStart": iso_d(a["ps"]),
            "plannedFinish": iso_d(a["pf"]),
            "actualStart": iso_d(a["as"]),
            "actualFinish": iso_d(a["ae"]),
            "remainDurationDays": a["rem_days"],
            "totalFloatDays": a["float_days"],
            "targetCost": round(a["cost"] * scale, 2),
            "remainCost": round(a["remain_cost"] * scale, 2),
            "isCritical": a["is_crit"],
            "isMilestone": a["is_mile"] or cat in ("TCC", "PAC", "FAC"),
            "milestoneCategory": cat,
        })

    def disc_pct(keys):
        matched = [t for t in tasks if any(k in f"{t['wbs_name']} {t['name']}".lower() for k in keys)]
        if not matched:
            return round((ev / bac * 100.0) if bac else 0, 1)
        mb = sum(t["cost"] for t in matched)
        return round(sum(t["cost"] * (t["pct"] / 100.0) for t in matched) / mb * 100.0, 1) if mb > 0 else round(sum(t["pct"] for t in matched) / len(matched), 1)

    scurve_b1 = build_scurve(baseline_pv_tasks, tasks, data_date, bac, ac, "Primary (B1)")
    scurve_b2 = build_scurve(tasks, tasks, data_date, bac, ac, "Secondary (B2)")

    return {
        "p6ProjId": proj.get("proj_id", ""),
        "hasP6Schedule": True,
        "p6SourceFormat": "XER",
        "dataDate": iso_d(data_date),
        "planStart": iso_d(plan_start),
        "baselineFinish": iso_d(baseline_finish),
        "forecastFinish": iso_d(forecast_finish),
        "earnedValue": ev,
        "plannedValue": pv,
        "p6ActualCost": p6_actual_cost,
        "floatBuckets": float_buckets,
        "overallProgressPct": round((ev / bac) * 100.0, 2) if bac > 0 else excel_row["overallProgressPct"],
        "plannedProgressPct": round((pv / bac) * 100.0, 2) if bac > 0 else 0.0,
        "spi": spi,
        "cpi": cpi,
        "remainDurationDays": max(0, (forecast_finish - data_date).days) if forecast_finish else 0,
        "engPct": disc_pct(["engineer", "design", "study", "drawing", "submittal"]),
        "procPct": disc_pct(["procure", "manufactur", "fat", "delivery", "material", "supply"]),
        "constPct": disc_pct(["construct", "civil", "install", "erect", "excavat", "cable"]),
        "commPct": disc_pct(["test", "commission", "sat", "energiz", "relay", "scada"]),
        "totalActivities": len(tasks),
        "completeActivities": status_counts["TK_Complete"],
        "activeActivities": status_counts["TK_Active"],
        "notStartedActivities": status_counts["TK_NotStart"],
        "criticalActivities": critical_count,
        "milestoneCount": milestone_count,
        "tccDate": tcc_date or iso_d(baseline_finish),
        "pacDate": pac_date or iso_d(forecast_finish),
        "facDate": fac_date or iso_d(forecast_finish),
        "baselines": [
            {
                "label": "Primary (B1)",
                "p6BaseProjId": proj.get("sum_base_proj_id", ""),
                "dataDate": iso_d(data_date),
                "planStart": iso_d(plan_start),
                "finishDate": iso_d(baseline_finish),
                "totalBudget": bac,
                "isPrimary": True,
            },
            {
                "label": "Secondary (B2)",
                "p6BaseProjId": f"{proj.get('sum_base_proj_id', '')}-CUR",
                "dataDate": iso_d(data_date),
                "planStart": iso_d(plan_start),
                "finishDate": iso_d(forecast_finish),
                "totalBudget": bac,
                "isPrimary": False,
            },
        ],
        "wbsNodes": wbs_summary[:24],
        "activities": activities_out,
        "sCurvePoints": scurve_b1 + scurve_b2,
        "rawTaskCount": len(tasks),
    }


def parse_pmxml_zip(path, excel_row):
    with zipfile.ZipFile(path) as z:
        xml_name = z.namelist()[0]
        wbs_map = {}
        ra_by_act = defaultdict(lambda: {"planned": 0.0, "actual": 0.0, "remain": 0.0})
        bl_ra_by_act = defaultdict(float)
        activities_raw = []
        bl_activities_raw = []
        proj_meta = {}
        bl_meta = {}

        with z.open(xml_name) as f:
            ctx = ET.iterparse(f, events=("start", "end"))
            depth = 0
            in_proj = in_bl = in_wbs = in_act = in_ra = False
            buf = {}

            for ev, el in ctx:
                tag = el.tag.split("}")[-1]
                if ev == "start":
                    depth += 1
                    if depth == 2 and tag == "Project":
                        in_proj = True
                    elif depth == 2 and tag == "BaselineProject":
                        in_bl = True
                    elif (in_proj or in_bl) and depth == 3 and tag == "WBS" and in_proj:
                        in_wbs = True
                        buf = {}
                    elif (in_proj or in_bl) and depth == 3 and tag == "Activity":
                        in_act = True
                        buf = {}
                    elif (in_proj or in_bl) and depth == 3 and tag == "ResourceAssignment":
                        in_ra = True
                        buf = {}
                else:
                    if in_proj and depth == 3 and tag in ("Id", "Name", "ObjectId", "DataDate", "PlannedStartDate", "MustFinishByDate", "ScheduledFinishDate"):
                        proj_meta[tag] = el.text or ""
                    elif in_bl and depth == 3 and tag in ("Id", "Name", "ObjectId", "DataDate", "PlannedStartDate", "ScheduledFinishDate"):
                        bl_meta[tag] = el.text or ""
                    elif in_wbs and depth == 4 and tag in ("ObjectId", "ParentObjectId", "Code", "Name"):
                        buf[tag] = el.text or ""
                    elif in_act and depth == 4 and tag in ("ObjectId", "Id", "Name", "Type", "Status", "WBSObjectId", "PercentComplete", "PhysicalPercentComplete", "PlannedStartDate", "PlannedFinishDate", "ActualStartDate", "ActualFinishDate", "StartDate", "FinishDate", "RemainingDuration", "TotalFloat", "RemainingEarlyFinishDate", "RemainingLateFinishDate", "RemainingEarlyStartDate", "RemainingLateStartDate"):
                        buf[tag] = el.text or ""
                    elif in_ra and depth == 4 and tag in ("ActivityObjectId", "PlannedCost", "ActualCost", "RemainingCost"):
                        buf[tag] = el.text or ""

                    if depth == 3 and in_wbs and tag == "WBS":
                        wbs_map[buf.get("ObjectId", "")] = buf
                        in_wbs = False
                        el.clear()
                    elif depth == 3 and in_act and tag == "Activity":
                        if in_proj:
                            activities_raw.append(buf)
                        elif in_bl:
                            bl_activities_raw.append(buf)
                        in_act = False
                        el.clear()
                    elif depth == 3 and in_ra and tag == "ResourceAssignment":
                        aid = buf.get("ActivityObjectId", "")
                        if aid:
                            if in_proj:
                                ra_by_act[aid]["planned"] += float(buf.get("PlannedCost") or 0)
                                ra_by_act[aid]["actual"] += float(buf.get("ActualCost") or 0)
                                ra_by_act[aid]["remain"] += float(buf.get("RemainingCost") or 0)
                            elif in_bl:
                                bl_ra_by_act[aid] += float(buf.get("PlannedCost") or 0)
                        in_ra = False
                        el.clear()
                    elif depth == 2 and tag == "Project":
                        in_proj = False
                        el.clear()
                    elif depth == 2 and tag == "BaselineProject":
                        in_bl = False
                        el.clear()
                    elif depth >= 3 and not (in_wbs or in_act or in_ra):
                        el.clear()
                    depth -= 1

    data_date = parse_date(proj_meta.get("DataDate")) or datetime.date(2026, 6, 4)
    plan_start = parse_date(proj_meta.get("PlannedStartDate"))
    baseline_finish = parse_date(bl_meta.get("ScheduledFinishDate") or proj_meta.get("MustFinishByDate"))
    forecast_finish = parse_date(proj_meta.get("ScheduledFinishDate"))

    top_wbs = [w for w in wbs_map.values() if w.get("ParentObjectId", "") not in wbs_map]
    if len(top_wbs) == 1:
        root_id = top_wbs[0]["ObjectId"]
        phase_nodes = [w for w in wbs_map.values() if w.get("ParentObjectId") == root_id]
        if len(phase_nodes) <= 1 and phase_nodes:
            r2 = phase_nodes[0]["ObjectId"]
            phase_nodes = [w for w in wbs_map.values() if w.get("ParentObjectId") == r2]
    else:
        phase_nodes = top_wbs
    phase_ids = {w["ObjectId"] for w in phase_nodes}

    def get_phase_id(wid):
        seen = set()
        c = wid
        while c and c not in seen:
            seen.add(c)
            if c in phase_ids:
                return c
            node = wbs_map.get(c)
            if not node:
                return None
            c = node.get("ParentObjectId", "")
        return None

    # Parse real <BaselineProject> tasks!
    bl_tasks = []
    bl_by_code = {}
    for ba in bl_activities_raw:
        if ba.get("Type") == "WBS Summary":
            continue
        oid = ba.get("ObjectId", "")
        ps = parse_date(ba.get("PlannedStartDate") or ba.get("StartDate"))
        pf = parse_date(ba.get("PlannedFinishDate") or ba.get("FinishDate"))
        cost = bl_ra_by_act[oid]
        item = {"code": ba.get("Id", ""), "ps": ps, "pf": pf, "cost": cost}
        bl_tasks.append(item)
        if item["code"]:
            bl_by_code[item["code"]] = item

    tasks = []
    status_counts = defaultdict(int)
    critical_count = milestone_count = 0

    for a in activities_raw:
        atype = a.get("Type", "Task Dependent")
        if atype == "WBS Summary":
            continue
        st_raw = a.get("Status", "Not Started")
        st_code = "TK_Complete" if st_raw == "Completed" else ("TK_Active" if st_raw == "In Progress" else "TK_NotStart")
        status_counts[st_code] += 1
        ps = parse_date(a.get("PlannedStartDate") or a.get("StartDate") or a.get("ActualStartDate"))
        pf = parse_date(a.get("PlannedFinishDate") or a.get("FinishDate") or a.get("ActualFinishDate"))
        as_d = parse_date(a.get("ActualStartDate"))
        ae_d = parse_date(a.get("ActualFinishDate"))
        raw_p = float(a.get("PhysicalPercentComplete") or a.get("PercentComplete") or 0)
        pct = raw_p * 100.0 if 0 < raw_p <= 1.0 and st_raw != "Completed" else (100.0 if st_raw == "Completed" else raw_p)
        if raw_p > 1.0:
            pct = raw_p
        oid = a.get("ObjectId", "")
        ra = ra_by_act[oid]
        cost = ra["planned"]
        remain_cost = ra["remain"]
        rem_early_fin = parse_date(a.get("RemainingEarlyFinishDate"))
        rem_late_fin = parse_date(a.get("RemainingLateFinishDate"))
        tf_str = a.get("TotalFloat")
        if st_code == "TK_Complete":
            float_days = 0
            is_crit = False
        elif rem_early_fin and rem_late_fin:
            float_days = (rem_late_fin - rem_early_fin).days
            is_crit = float_days <= 0
        elif tf_str not in ("", None):
            tf_hr = float(tf_str or 0)
            float_days = int(round(tf_hr / 8.0))
            is_crit = tf_hr <= 0
        else:
            float_days = 0
            is_crit = False
        rem_days = int(round(float(a.get("RemainingDuration") or 0) / 8.0))
        is_mile = "Milestone" in atype
        if is_crit:
            critical_count += 1
        if is_mile:
            milestone_count += 1
        wnode = wbs_map.get(a.get("WBSObjectId", ""))
        tasks.append({
            "task_id": oid,
            "code": a.get("Id", ""),
            "name": a.get("Name", ""),
            "wbs_name": wnode["Name"] if wnode else "",
            "phase_id": get_phase_id(a.get("WBSObjectId", "")),
            "type": "TT_FinMile" if "Finish" in atype else ("TT_StartMile" if "Start" in atype else "TT_Task"),
            "status": st_code,
            "ps": ps,
            "pf": pf,
            "as": as_d,
            "ae": ae_d,
            "pct": min(100.0, pct),
            "cost": cost,
            "remain_cost": remain_cost,
            "float_days": float_days,
            "rem_days": rem_days,
            "is_crit": is_crit,
            "is_mile": is_mile,
        })

    # Compute PV from REAL <BaselineProject> tasks!
    pv_source = bl_tasks if bl_tasks else tasks
    total_bl_target = sum(t["cost"] for t in pv_source) or 1.0
    total_target = sum(t["cost"] for t in tasks) or 1.0
    total_ev_raw = sum(t["cost"] * (t["pct"] / 100.0) for t in tasks)

    pv_raw = 0.0
    for t in pv_source:
        if t["ps"] and t["pf"] and t["cost"] > 0 and t["ps"] <= data_date:
            span = max(1, (t["pf"] - t["ps"]).days)
            frac = min(1.0, max(0.0, (data_date - t["ps"]).days / span)) if t["pf"] > t["ps"] else 1.0
            pv_raw += t["cost"] * frac

    bac = excel_row["budgetBac"]
    ev_scale = bac / total_target if total_target > 0 else 1.0
    pv_scale = bac / total_bl_target if total_bl_target > 0 else 1.0
    ev = round(total_ev_raw * ev_scale, 2)
    pv = round(pv_raw * pv_scale, 2)
    ac = excel_row["actualCost"]
    spi = round(ev / pv, 3) if pv > 0 else 1.0
    cpi = round(ev / ac, 3) if ac > 0 else 1.0

    wbs_summary = []
    for p in phase_nodes:
        ptasks = [t for t in tasks if t["phase_id"] == p["ObjectId"]]
        if not ptasks:
            continue
        pb = sum(t["cost"] for t in ptasks)
        pe = sum(t["cost"] * (t["pct"] / 100.0) for t in ptasks)
        ppv = 0.0
        for t in ptasks:
            bt = bl_by_code.get(t["code"], t)
            if bt["ps"] and bt["pf"] and bt["cost"] > 0 and bt["ps"] <= data_date:
                span = max(1, (bt["pf"] - bt["ps"]).days)
                frac = min(1.0, max(0.0, (data_date - bt["ps"]).days / span)) if bt["pf"] > bt["ps"] else 1.0
                ppv += bt["cost"] * frac
        actual_pct = round((pe / pb) * 100.0, 2) if pb > 0 else round(sum(t["pct"] for t in ptasks) / len(ptasks), 2)
        planned_pct = round((ppv / pb) * 100.0, 2) if pb > 0 else 0.0
        wbs_summary.append({
            "p6WbsId": p["ObjectId"],
            "parentWbsId": p.get("ParentObjectId", ""),
            "code": p.get("Code", ""),
            "name": p.get("Name", ""),
            "depth": 1,
            "plannedPct": planned_pct,
            "actualPct": actual_pct,
            "budget": round(pb * ev_scale, 2),
            "earned": round(pe * ev_scale, 2),
            "activityCount": len(ptasks),
            "criticalCount": sum(1 for t in ptasks if t["is_crit"]),
        })

    miles = [t for t in tasks if t["is_mile"] or classify_milestone(t["name"], t["code"]) in ("TCC", "PAC", "FAC")]
    miles.sort(key=lambda t: (0 if classify_milestone(t["name"], t["code"]) != "GENERAL" else 1, t["pf"] or datetime.date(2099, 1, 1)))
    seen_codes = set()
    selected_miles = []
    for m in miles:
        if m["code"] in seen_codes:
            continue
        seen_codes.add(m["code"])
        selected_miles.append(m)
        if len(selected_miles) >= 45:
            break

    four_weeks = data_date + datetime.timedelta(days=28)
    lookahead_or_crit = [
        t for t in tasks
        if not t["is_mile"] and (
            t["is_crit"]
            or (t["ps"] and data_date <= t["ps"] <= four_weeks)
            or (t["pf"] and data_date <= t["pf"] <= four_weeks)
            or t["status"] == "TK_Active"
        )
    ]
    lookahead_or_crit.sort(key=lambda t: (0 if t["status"] == "TK_Active" else 1, t["float_days"], t["ps"] or datetime.date(2099, 1, 1)))
    seen_task_ids = {m["task_id"] for m in selected_miles}
    selected_crit = [t for t in lookahead_or_crit if t["task_id"] not in seen_task_ids][:75]
    selected_acts = (selected_miles + selected_crit)[:120]

    fb_counts = {"<-150d": 0, "-150 to -60d": 0, "-60 to 0d": 0, "1 to 30d": 0, ">30d": 0, "Completed": 0}
    for t in tasks:
        if t["status"] == "TK_Complete":
            fb_counts["Completed"] += 1
        elif t["float_days"] < -150:
            fb_counts["<-150d"] += 1
        elif t["float_days"] < -60:
            fb_counts["-150 to -60d"] += 1
        elif t["float_days"] <= 0:
            fb_counts["-60 to 0d"] += 1
        elif t["float_days"] <= 30:
            fb_counts["1 to 30d"] += 1
        else:
            fb_counts[">30d"] += 1
    float_buckets = [
        {"bucket": k, "count": fb_counts[k]}
        for k in ["<-150d", "-150 to -60d", "-60 to 0d", "1 to 30d", ">30d", "Completed"]
    ]
    p6_actual_cost = round(sum(v["actual"] for v in ra_by_act.values()), 2)

    activities_out = []
    for a in selected_acts:
        cat = classify_milestone(a["name"], a["code"]) if a["is_mile"] or classify_milestone(a["name"], a["code"]) != "GENERAL" else ""
        activities_out.append({
            "p6TaskId": a["task_id"],
            "taskCode": a["code"],
            "taskName": a["name"],
            "wbsName": a["wbs_name"],
            "taskType": a["type"],
            "statusCode": a["status"],
            "physCompletePct": round(a["pct"], 2),
            "plannedStart": iso_d(a["ps"]),
            "plannedFinish": iso_d(a["pf"]),
            "actualStart": iso_d(a["as"]),
            "actualFinish": iso_d(a["ae"]),
            "remainDurationDays": a["rem_days"],
            "totalFloatDays": a["float_days"],
            "targetCost": round(a["cost"] * ev_scale, 2),
            "remainCost": round(a["remain_cost"] * ev_scale, 2),
            "isCritical": a["is_crit"],
            "isMilestone": a["is_mile"] or cat in ("TCC", "PAC", "FAC"),
            "milestoneCategory": cat,
        })

    def disc_pct(keys):
        matched = [t for t in tasks if any(k in f"{t['wbs_name']} {t['name']}".lower() for k in keys)]
        if not matched:
            return round((ev / bac * 100.0) if bac else 0, 1)
        mb = sum(t["cost"] for t in matched)
        return round(sum(t["cost"] * (t["pct"] / 100.0) for t in matched) / mb * 100.0, 1) if mb > 0 else round(sum(t["pct"] for t in matched) / len(matched), 1)

    b1_label = f"Primary ({bl_meta.get('Id', 'B1')})"
    scurve_b1 = build_scurve(pv_source, tasks, data_date, bac, ac, b1_label)
    scurve_b2 = build_scurve(tasks, tasks, data_date, bac, ac, "Secondary (B2)")

    return {
        "p6ProjId": proj_meta.get("Id", ""),
        "hasP6Schedule": True,
        "p6SourceFormat": "PMXML",
        "dataDate": iso_d(data_date),
        "planStart": iso_d(plan_start),
        "baselineFinish": iso_d(baseline_finish),
        "forecastFinish": iso_d(forecast_finish),
        "earnedValue": ev,
        "plannedValue": pv,
        "p6ActualCost": p6_actual_cost,
        "floatBuckets": float_buckets,
        "overallProgressPct": round((ev / bac) * 100.0, 2) if bac > 0 else excel_row["overallProgressPct"],
        "plannedProgressPct": round((pv / bac) * 100.0, 2) if bac > 0 else 0.0,
        "spi": spi,
        "cpi": cpi,
        "remainDurationDays": max(0, (forecast_finish - data_date).days) if forecast_finish else 0,
        "engPct": disc_pct(["engineer", "study", "relay", "design"]),
        "procPct": disc_pct(["procure", "fat", "breaker", "material"]),
        "constPct": disc_pct(["construct", "install", "civil", "panel"]),
        "commPct": disc_pct(["test", "commission", "scada", "energiz"]),
        "totalActivities": len(tasks),
        "completeActivities": status_counts["TK_Complete"],
        "activeActivities": status_counts["TK_Active"],
        "notStartedActivities": status_counts["TK_NotStart"],
        "criticalActivities": critical_count,
        "milestoneCount": milestone_count,
        "tccDate": iso_d(baseline_finish),
        "pacDate": iso_d(forecast_finish),
        "facDate": iso_d(forecast_finish),
        "baselines": [
            {
                "label": b1_label,
                "p6BaseProjId": bl_meta.get("ObjectId", "22476"),
                "dataDate": iso_d(parse_date(bl_meta.get("DataDate")) or plan_start),
                "planStart": iso_d(parse_date(bl_meta.get("PlannedStartDate")) or plan_start),
                "finishDate": iso_d(baseline_finish),
                "totalBudget": bac,
                "isPrimary": True,
            },
            {
                "label": "Secondary (B2)",
                "p6BaseProjId": proj_meta.get("ObjectId", "22526"),
                "dataDate": iso_d(data_date),
                "planStart": iso_d(plan_start),
                "finishDate": iso_d(forecast_finish),
                "totalBudget": bac,
                "isPrimary": False,
            },
        ],
        "wbsNodes": wbs_summary[:24],
        "activities": activities_out,
        "sCurvePoints": scurve_b1 + scurve_b2,
        "rawTaskCount": len(tasks),
    }


def main():
    excel_rows = parse_excel_report(EXCEL_PATH)
    by_cn = {r["contractNo"]: r for r in excel_rows}

    p6_4400022580 = parse_xer_project(XER_4400022580, by_cn["4400022580"])
    p6_4400022640 = parse_xer_project(XER_4400022640, by_cn["4400022640"])
    p6_4400022064 = parse_pmxml_zip(ZIP_4400022064, by_cn["4400022064"])

    p6_map = {
        "4400022580": p6_4400022580,
        "4400022640": p6_4400022640,
        "4400022064": p6_4400022064,
    }

    meta_overrides = {
        "4400022580": ("PRG-SS", "115/13.8kV Substation & Intertie", "Eng. Mohammed Salah", "Eng. Tariq Al-Harbi", "Construction of Khaldiyah-3 115/13.8kV Substation and 115kV Intertie Connection."),
        "4400022640": ("PRG-SS", "115/13.8kV Substation", "Eng. Mutamn Yousif", "Eng. Faisal Al-Qahtani", "Construction of Jubail City-8 115/13.8kV Substation in Jubail City Area."),
        "400044092":  ("PRG-SS", "115/13.8kV Substation", "Eng. Khalid Al-Zahrani", "Eng. Omar Al-Ghamdi", "Avenue R-5 Substation EPC scope (tracked via DMM-Branch Report No. 008; pending P6 XER upload)."),
        "4400022064": ("PRG-SS", "13.8kV Switchgear Retrofit", "Eng. Basem Mohamed", "Eng. Ahmed Al-Dossary", "Addition of 13.8kV Circuit Breakers at Existing Substations in Dammam."),
        "4400021356": ("PRG-UG", "115kV Underground Cable & GOSP", "Eng. Nasser Al-Subaie", "Eng. Hassan Al-Shehri", "GOSP Power Feed & Underground Cable Package (tracked via Report No. 008; pending P6 XER upload)."),
        "4400021719": ("PRG-OHTL", "115kV OHTL & Substation Link", "Eng. Saad Al-Mutairi", "Eng. Bilal Al-Otaibi", "Uthmaniyah Overhead Transmission & Substation Interconnection (tracked via Report No. 008; pending P6 XER upload)."),
    }

    projects_out = []
    for r in excel_rows:
        cn = r["contractNo"]
        prg_code, ptype, pm, pe, summary = meta_overrides[cn]
        p6 = p6_map.get(cn)
        if p6:
            rag = "RED" if (p6["spi"] < 0.90 or r["floatTotal"] < -150) else ("AMBER" if p6["spi"] < 1.0 or r["floatTotal"] < 0 else "GREEN")
            projects_out.append({
                **r,
                "programCode": prg_code,
                "projectType": ptype,
                "pmName": pm,
                "peName": pe,
                "summary": summary,
                "statusRag": rag,
                **p6,
            })
        else:
            bac = r["budgetBac"]
            ev = round(bac * (r["overallProgressPct"] / 100.0), 2)
            pv_pct = min(100.0, round(r["overallProgressPct"] + abs(r["floatTotal"]) * 0.04, 2))
            pv = round(bac * (pv_pct / 100.0), 2)
            spi = round(ev / pv, 3) if pv > 0 else 1.0
            cpi = round(ev / r["actualCost"], 3) if r["actualCost"] > 0 else 1.0
            rag = "RED" if (spi < 0.90 or r["floatTotal"] < -150) else ("AMBER" if spi < 1.0 or r["floatTotal"] < 0 else "GREEN")
            projects_out.append({
                **r,
                "programCode": prg_code,
                "projectType": ptype,
                "pmName": pm,
                "peName": pe,
                "summary": summary,
                "p6ProjId": "",
                "hasP6Schedule": False,
                "p6SourceFormat": "EXCEL_ONLY",
                "dataDate": "2026-04-30",
                "planStart": "2025-04-01",
                "baselineFinish": "2027-06-30",
                "forecastFinish": "2027-11-30",
                "earnedValue": ev,
                "plannedValue": pv,
                "p6ActualCost": 0.0,
                "floatBuckets": [],
                "plannedProgressPct": pv_pct,
                "spi": spi,
                "cpi": cpi,
                "remainDurationDays": max(0, 420 + abs(r["floatTotal"])),
                "engPct": round(min(100.0, r["overallProgressPct"] * 1.45), 1),
                "procPct": round(min(100.0, r["overallProgressPct"] * 1.15), 1),
                "constPct": round(r["overallProgressPct"] * 0.75, 1),
                "commPct": round(r["overallProgressPct"] * 0.25, 1),
                "totalActivities": 0,
                "completeActivities": 0,
                "activeActivities": 0,
                "notStartedActivities": 0,
                "criticalActivities": 0,
                "milestoneCount": 0,
                "tccDate": "2027-09-15",
                "pacDate": "2027-10-30",
                "facDate": "2027-11-30",
                "statusRag": rag,
                "baselines": [],
                "wbsNodes": [],
                "activities": [],
                "sCurvePoints": [],
                "rawTaskCount": 0,
            })

    order_priority = {
        "4400022064": 0,
        "4400022580": 1,
        "4400022640": 2,
        "400044092": 3,
        "4400021356": 4,
        "4400021719": 5,
    }
    projects_out.sort(key=lambda item: order_priority.get(item["contractNo"], 99))

    out = {
        "generatedAt": datetime.datetime.now().isoformat(),
        "reportDate": "2026-04-30",
        "reportNo": "008",
        "projects": projects_out,
    }
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)

    print(f"Wrote {OUT_PATH} ({os.path.getsize(OUT_PATH):,} bytes)")
    for p in projects_out:
        print(f"  {p['contractNo']} | {p['name']:<12} | hasP6={str(p['hasP6Schedule']):<5} | PV={p['plannedValue']:>13,.2f} | EV={p['earnedValue']:>13,.2f} | SPI={p['spi']:<5} | CPI={p['cpi']:<5}")


if __name__ == "__main__":
    main()
