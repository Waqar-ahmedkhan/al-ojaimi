import { test, expect, type Page } from "@playwright/test";
import path from "node:path";

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: /13\.8kV Circuit Breakers/i })).toBeVisible();
}

test.describe("DMM-Branch Primavera P6 Control System E2E (Apple Obsidian UX & Edge-Case Suite)", () => {
  test("Split Login + Minimal Overview (no hero banner), 4 Sparkline KPIs, Delivery Pipeline, S-Curve, Radial Gauge, 3-Role Switcher & Spotlight Jump", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    // Auth gate redirects to /login and public visual assets return 200
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Al-Ojaimi DMM-Branch P6 Control" })).toBeVisible();
    const imgRes = await page.request.get("/images/substation-hero.jpg");
    expect(imgRes.status()).toBe(200);

    // Reject invalid password
    await page.getByLabel("Username").fill("arifmehmood");
    await page.getByLabel("Password", { exact: true }).fill("WrongPassword");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.getByText("Invalid username or password.")).toBeVisible();

    // Sign in as arifmehmood
    await signIn(page, "arifmehmood", "Arif@Dmm2026!");
    await expect(page.getByText("@arifmehmood")).toBeVisible();

    // Minimal Overview: NO hero banner image, clean canvas metadata line, 4 Sparkline KPI cards, Delivery Pipeline, S-Curve & Gauge
    await expect(page.getByAltText("13.8kV Electrical Switchgear Substation")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Project Budget/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Work Completed/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Schedule Delay/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Money Spent/i })).toBeVisible();
    await expect(page.getByTestId("delivery-pipeline-flow")).toBeVisible();
    await expect(page.getByTestId("chart-scurve").locator("svg.recharts-surface").first()).toBeVisible();
    await expect(page.getByTestId("radial-completion-gauge")).toBeVisible();

    // Collapsible Accordion Sidebar: sub-items of Schedule & Delays stay collapsed on Overview
    await expect(page.locator("aside").getByRole("link", { name: "Milestones" })).toHaveCount(0);

    // 3-Role Switcher: Admin, Director, Project Director -> Director read-only executive view
    await page.getByLabel("Switch Role Preview").click();
    await expect(page.getByRole("option", { name: "Admin", exact: true })).toBeVisible();
    await expect(page.getByRole("option", { name: "Director", exact: true })).toBeVisible();
    await expect(page.getByRole("option", { name: "Project Director", exact: true })).toBeVisible();
    await page.getByRole("option", { name: "Director", exact: true }).click();
    await expect(page.getByRole("link", { name: "Executive Report" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Upload Update" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Settings & Users/i })).toHaveCount(0);
    await page.getByLabel("Switch Role Preview").click();
    await page.getByRole("option", { name: "Admin", exact: true }).click();
    await expect(page.getByRole("link", { name: /Settings & Users/i })).toBeVisible();

    // Verify executive avatar asset serves cleanly
    const avatarRes = await page.request.get("/images/avatars/arif.jpg");
    expect(avatarRes.status()).toBe(200);

    // Baseline Switcher & Budget/Contract toggle in S-Curve header
    await page.getByLabel("Dashboard Baseline").click();
    await page.getByRole("option", { name: "Secondary (B2)" }).click();
    await expect(page.getByLabel("Dashboard Baseline")).toContainText("Secondary (B2)");

    await page.getByRole("button", { name: "Contract", exact: true }).click();
    await expect(page.getByRole("button", { name: "Contract", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Budget", exact: true }).click();
    await expect(page.getByRole("button", { name: "Budget", exact: true })).toHaveAttribute("aria-pressed", "true");

    // Click Schedule Delay KPI card -> /schedule?tab=delays -> Sidebar automatically expands Schedule & Delays -> click Milestones
    await page.getByRole("link", { name: /Schedule Delay/i }).click();
    await expect(page).toHaveURL(/\/schedule\?tab=delays/);
    await expect(page.getByText("Worst Delayed Tasks")).toBeVisible();
    await page.locator("aside").getByRole("link", { name: "Milestones" }).click();
    await expect(page).toHaveURL(/\/schedule\?tab=milestones/);
    await expect(page.getByText(/Milestone Tracker/i)).toBeVisible();

    // Centered top-bar Spotlight Search Pill (⌘K) -> Site & Delivery / Materials
    await page.locator("header").getByRole("button", { name: "Open Command Palette" }).click();
    await page.getByPlaceholder("Search CN, tasks, milestones, or jump...").fill("Materials");
    await page.getByRole("button", { name: /Materials & FAT Packages/i }).click();
    await expect(page).toHaveURL(/\/delivery\?tab=materials/);
    await expect(page.getByText(/Factory Acceptance Testing/i)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("Sign in as waqarahmed: Schedule Lookahead & Milestones, Site & Delivery, Finance & PM Commentary", async ({ page }) => {
    await signIn(page, "waqarahmed", "Waqar@Dmm2026!");
    await expect(page.getByText("@waqarahmed")).toBeVisible();

    // Room 2: Schedule & Delays
    await page.goto("/schedule");
    await expect(page.getByTestId("chart-float-distribution").locator("svg.recharts-surface").first()).toBeVisible();
    await page.getByRole("tab", { name: /Lookahead & Tasks/i }).click();
    await page.getByRole("button", { name: "2-Week Lookahead" }).click();
    await page.getByRole("button", { name: "4-Week Lookahead" }).click();
    await page.getByRole("tab", { name: /Milestones/i }).click();
    await expect(page.getByText(/Milestone Tracker/i)).toBeVisible();

    // Room 3: Site & Delivery
    await page.goto("/delivery");
    await expect(page.getByTestId("dotted-phase-bars")).toBeVisible();
    await page.getByRole("tab", { name: /Materials & FAT/i }).click();
    await expect(page.getByText("CB13-PO-SWGR-01")).toBeVisible();
    await page.getByRole("tab", { name: /Outage & Testing/i }).click();
    await expect(page.getByText("CB13-TC-SOE-02")).toBeVisible();

    // Room 4: Budget & Cash
    await page.goto("/finance");
    await expect(page.getByTestId("segmented-budget-bar")).toBeVisible();
    await expect(page.getByTestId("chart-cost-histogram").locator("svg.recharts-surface").first()).toBeVisible();
    await expect(page.getByText(/Finance ERP vs\. Primavera P6 Reconciliation/i)).toBeVisible();

    // Room 5: Updates & Reports -> Manager Notes persistence
    const noteText = `Waqar E2E recovery note ${Date.now()}`;
    await page.goto("/updates?tab=notes");
    await page.getByPlaceholder(/Explain critical path slip/i).fill(noteText);
    await page.getByRole("button", { name: "Save Commentary" }).click();
    await expect(page.locator("p", { hasText: noteText })).toBeVisible();

    await page.reload();
    await expect(page.locator("p", { hasText: noteText })).toBeVisible();
  });

  test("Archive-Only Soft Delete UX, User Management & Audit Trail Attribution", async ({ page }) => {
    await signIn(page, "arifmehmood", "Arif@Dmm2026!");

    const riskTitle = `Arif Audit Risk ${Date.now()}`;
    await page.goto("/updates?tab=notes");
    await page.getByRole("button", { name: /Add Risk/i }).click();
    await page.getByPlaceholder(/SEC outage approval/i).fill(riskTitle);
    await page.getByRole("button", { name: "Save Risk" }).click();
    await expect(page.getByText(riskTitle)).toBeVisible();

    await page.getByRole("button", { name: `Delete ${riskTitle}` }).click();
    await expect(page.getByText(/archived \(not permanently deleted\)/i)).toBeVisible();
    await page.getByRole("button", { name: "Archive Record" }).click();
    await expect(page.getByText(riskTitle)).toHaveCount(0);

    await page.getByLabel("Show Archived").click();
    await expect(page.getByText(riskTitle)).toBeVisible();
    await page.locator("tr", { hasText: riskTitle }).getByRole("button", { name: "Restore" }).click();
    await page.getByLabel("Show Archived").click();
    await expect(page.getByText(riskTitle)).toBeVisible();

    await page.goto("/settings");
    await expect(page.getByText("arifmehmood", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("waqarahmed", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("ARCHIVE").first()).toBeVisible();
    await expect(page.getByText("RESTORE").first()).toBeVisible();
    await expect(page.getByText("Arif Mehmood (arifmehmood)").first()).toBeVisible();
  });

  test("3-Channel Data Ingestion inside Updates Hub: Real P6 .XER, Excel .XLSX & Live Connectors", async ({ page }) => {
    await signIn(page, "waqarahmed", "Waqar@Dmm2026!");
    await page.goto("/updates?tab=upload");

    // Channel 1: Primavera P6 .XER -> Import to update 2nd real project & verify identical UI + Switcher without unmounting
    const xerPath = path.resolve(process.cwd(), "../data/p6-schedules/cn-4400022640-jubail-08-update-2026-06-04.xer");
    await page.getByTestId("p6-file-input").setInputFiles(xerPath);
    await expect(page.getByText(/Validation Preview:/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Schedule-C XER detected: act_reg_cost is 0\.00/i)).toBeVisible();
    await expect(page.getByText("2,316", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Import & Update Dashboard" }).click();
    await expect(page.getByText(/Committed cleanly and logged in Audit Trail/i)).toBeVisible({ timeout: 20_000 });

    // Channel 2: Excel .XLSX
    await page.getByRole("tab", { name: /Excel & CSV/i }).click();
    const xlsxPath = path.resolve(process.cwd(), "../data/portfolio-reports/dmm-branch-projects-status-report-r008-2026-04-30.xlsx");
    await page.getByTestId("excel-file-input").setInputFiles(xlsxPath);
    await expect(page.getByText(/Detected 6 contract rows/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("cell", { name: "UTHMANIYAH" })).toBeVisible();

    // Channel 3: Live Connectors
    await page.getByRole("tab", { name: /Live Connectors/i }).click();
    await page.getByRole("button", { name: "Verify EPPM Connector" }).click();
    await expect(page.getByText(/P6 EPPM REST endpoint format/i)).toBeVisible();
    await page.getByRole("button", { name: "Verify Oracle DB Bridge" }).click();
    await expect(page.getByText(/Local Oracle\/MSSQL Read-Only bridge/i)).toBeVisible();

    // Switch back and forth via Sidebar Project Switcher & verify identical 5-room Overview UI
    await page.goto("/");
    await expect(page.getByText("CN 4400022640").first()).toBeVisible();
    await expect(page.getByTestId("delivery-pipeline-flow")).toBeVisible();
    await expect(page.getByTestId("chart-scurve").locator("svg.recharts-surface").first()).toBeVisible();
    await expect(page.getByTestId("radial-completion-gauge")).toBeVisible();

    await page.getByRole("button", { name: "Switch Project" }).click();
    await expect(page.getByTestId("project-switcher-menu")).toBeVisible();
    await page.getByTestId("project-switcher-menu").getByRole("button", { name: /13\.8kV Circuit Breakers/i }).click();
    await expect(page.getByRole("heading", { level: 1, name: /13\.8kV Circuit Breakers/i })).toBeVisible();
  });

  test("Live Spotlight Search across P6 Procurement, Contracts & Instant Navigation", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await signIn(page, "arifmehmood", "Arif@Dmm2026!");

    // Search live procurement item in SQLite via Spotlight API
    await page.locator("header").getByRole("button", { name: "Open Command Palette" }).click();
    const input = page.getByPlaceholder("Search CN, tasks, milestones, or jump...");
    await input.fill("CB13-PO-SWGR-01");
    await expect(page.getByRole("button", { name: /CB13-PO-SWGR-01/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: /CB13-PO-SWGR-01/i }).click();
    await expect(page).toHaveURL(/\/delivery\?tab=materials/);
    await expect(page.getByText(/Factory Acceptance Testing/i)).toBeVisible();

    // Search real Contract Number 4400022580 -> switches active project to Khaldiyah 3 Substation
    await page.goto("/");
    await page.locator("header").getByRole("button", { name: "Open Command Palette" }).click();
    await page.getByPlaceholder("Search CN, tasks, milestones, or jump...").fill("4400022580");
    await expect(page.getByRole("button", { name: /Khaldiyah 3 Substation/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: /Khaldiyah 3 Substation/i }).click();
    await expect(page.getByRole("heading", { level: 1, name: /Khaldiyah 3 Substation/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("Messy Data & Edge-Case Stress Tests: Corrupt XER, Unsupported File, Dirty CSV, Duplicate CN 409 & Excel-Only Contract", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await signIn(page, "waqarahmed", "Waqar@Dmm2026!");
    await page.goto("/updates?tab=upload");

    // 1. Corrupt XER without TASK rows
    await page.getByTestId("p6-file-input").setInputFiles({
      name: "corrupt-schedule.xer",
      mimeType: "text/plain",
      buffer: Buffer.from("GARBAGE DATA WITHOUT TASKS\n12345"),
    });
    await expect(page.getByText(/No TASK rows found inside XER file/i)).toBeVisible({ timeout: 10_000 });

    // 2. Unsupported .txt file
    await page.getByTestId("p6-file-input").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello world"),
    });
    await expect(page.getByText(/Unsupported file extension '\.txt'/i)).toBeVisible({ timeout: 10_000 });

    // 3. Messy CSV with SAR currency, commas, percentage strings, and negative float
    await page.getByRole("tab", { name: /Excel & CSV/i }).click();
    await page.getByTestId("excel-file-input").setInputFiles({
      name: "messy-portfolio.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Sr,Name,CN,Project Value,Project Budget,Overall Progress %,Total Float\n1,Messy Test Substation,4400099999,"SAR 95,000,000","SAR 80,000,000","45.5%",-110\n'
      ),
    });
    await expect(page.getByText(/Detected 1 contract rows/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("cell", { name: "Messy Test Substation" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "SAR 95.00M" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "45.50%" })).toBeVisible();
    await expect(page.getByRole("cell", { name: /0 \/ 0 \/ -110d/i })).toBeVisible();

    // 4. Duplicate Contract Number 409 check in + Add New Project modal
    await page.getByRole("button", { name: "Switch Project" }).click();
    await page.getByRole("button", { name: "Add New Project" }).click();
    await page.getByLabel("Contract Number (CN)").fill("4400022064");
    await page.getByLabel("Project Name").fill("Duplicate Test");
    await page.getByRole("button", { name: "Create Project" }).click();
    await expect(page.getByText(/already exists/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Cancel" }).click();

    // 5. Switch to Excel-only contract (Avenue R-5 Substation / CN 400044092) & navigate all 5 rooms cleanly
    await page.getByRole("button", { name: "Switch Project" }).click();
    await page.getByTestId("project-switcher-menu").getByRole("button", { name: /Avenue R-5 Substation/i }).click();
    for (const r of ["/", "/schedule", "/delivery", "/finance", "/updates"]) {
      const res = await page.goto(r);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test("Apple Multi-Device Responsiveness (Desktop, iPad Portrait/Landscape, iPhone + Floating Dock) & Sign Out", async ({ page }) => {
    await signIn(page, "arifmehmood", "Arif@Dmm2026!");

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 820, height: 1180 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      for (const r of ["/", "/schedule", "/delivery", "/finance", "/updates", "/settings"]) {
        const res = await page.goto(r);
        expect(res?.status()).toBe(200);
        await expect(page.locator("h1").first()).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(1);
      }
    }

    // Verify Apple iPhone Floating Bottom Tab Bar works cleanly on 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const mobileDock = page.getByRole("navigation", { name: "Mobile Navigation" });
    await expect(mobileDock).toBeVisible();
    await mobileDock.getByRole("link", { name: "Schedule" }).click();
    await expect(page).toHaveURL(/\/schedule/);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.getByRole("button", { name: "Sign Out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Obsidian Dark mode is locked on across login and dashboard with no theme toggle and crisp charts", async ({ page }) => {
    await page.goto("/login");
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
    await expect(page.getByRole("button", { name: "Toggle theme" })).toHaveCount(0);

    await signIn(page, "arifmehmood", "Arif@Dmm2026!");
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
    await expect(page.getByRole("button", { name: "Toggle theme" })).toHaveCount(0);
    await expect(page.locator("svg.recharts-surface").first()).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: /13\.8kV Circuit Breakers/i })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
  });
});
