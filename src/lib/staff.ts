export type StaffDepartment =
  | "Leadership"
  | "Project Management"
  | "Engineering"
  | "Procurement"
  | "Commissioning";

export interface StaffProfile {
  id: string;
  name: string;
  username?: string;
  title: string;
  department: StaffDepartment;
  email: string;
  location: string;
  certification: string;
  assignedContracts: string[];
  avatar?: string;
  tone: "amber" | "sky" | "emerald" | "violet" | "indigo";
}

export const STAFF_DIRECTORY: StaffProfile[] = [
  {
    id: "staff-arif",
    name: "Arif Mehmood",
    username: "arifmehmood",
    title: "Branch Control Director",
    department: "Leadership",
    email: "arif.mehmood@alojaimi.com",
    location: "Dammam HQ",
    certification: "PMP · Branch Controls",
    assignedContracts: ["4400022064", "4400022580", "4400022640", "400044092", "4400021356", "4400021719"],
    avatar: "/images/avatars/arif.jpg",
    tone: "amber",
  },
  {
    id: "staff-waqar",
    name: "Waqar Ahmed",
    username: "waqarahmed",
    title: "Lead Planning & P6 Systems Engineer",
    department: "Leadership",
    email: "waqar.ahmed@alojaimi.com",
    location: "Dammam HQ",
    certification: "PSP · Primavera P6",
    assignedContracts: ["4400022064", "4400022580", "4400022640", "400044092", "4400021356", "4400021719"],
    avatar: "/images/avatars/waqar.jpg",
    tone: "sky",
  },
  {
    id: "staff-safdar",
    name: "Eng. Safdar Khan",
    title: "Portfolio Director — Eastern Province",
    department: "Leadership",
    email: "safdar.khan@alojaimi.com",
    location: "Dammam HQ",
    certification: "PMP · EHV Transmission",
    assignedContracts: ["4400022064", "4400022580", "4400022640", "400044092", "4400021356", "4400021719"],
    avatar: "/images/avatars/safdar.jpg",
    tone: "violet",
  },
  {
    id: "staff-basem",
    name: "Eng. Basem Mohamed",
    title: "Project Manager — 13.8kV Circuit Breakers",
    department: "Project Management",
    email: "basem.mohamed@alojaimi.com",
    location: "Dammam Substations",
    certification: "PMP · SEC Projects",
    assignedContracts: ["4400022064"],
    avatar: "/images/avatars/basem.jpg",
    tone: "emerald",
  },
  {
    id: "staff-ahmed",
    name: "Eng. Ahmed Al-Dossary",
    title: "Lead Protection & Control Engineer",
    department: "Engineering",
    email: "ahmed.dossary@alojaimi.com",
    location: "Dammam HQ",
    certification: "SEC Approved · P&C",
    assignedContracts: ["4400022064"],
    tone: "sky",
  },
  {
    id: "staff-salah",
    name: "Eng. Mohammed Salah",
    title: "Project Manager — Khaldiyah 3 Substation",
    department: "Project Management",
    email: "mohammed.salah@alojaimi.com",
    location: "Khaldiyah, Dammam",
    certification: "PMP · 115kV GIS",
    assignedContracts: ["4400022580"],
    tone: "indigo",
  },
  {
    id: "staff-tariq",
    name: "Eng. Tariq Al-Harbi",
    title: "Lead Testing & Commissioning Engineer",
    department: "Commissioning",
    email: "tariq.harbi@alojaimi.com",
    location: "Eastern Province",
    certification: "SEC Approved · SAT/TCC",
    assignedContracts: ["4400022580", "4400022064"],
    tone: "violet",
  },
  {
    id: "staff-mutamn",
    name: "Eng. Mutamn Yousif",
    title: "Project Manager — Jubail 08 Substation",
    department: "Project Management",
    email: "mutamn.yousif@alojaimi.com",
    location: "Jubail Industrial City",
    certification: "PMP · Substation EPC",
    assignedContracts: ["4400022640"],
    tone: "emerald",
  },
  {
    id: "staff-faisal",
    name: "Eng. Faisal Al-Qahtani",
    title: "Procurement & FAT Lead",
    department: "Procurement",
    email: "faisal.qahtani@alojaimi.com",
    location: "Dammam HQ",
    certification: "CIPS · Switchgear & FAT",
    assignedContracts: ["4400022640", "4400022064"],
    tone: "amber",
  },
  {
    id: "staff-khalid",
    name: "Eng. Khalid Al-Zahrani",
    title: "Senior Project Manager — Avenue R-5 Substation",
    department: "Project Management",
    email: "khalid.zahrani@alojaimi.com",
    location: "Al-Khobar / Dammam",
    certification: "PMP · 115/13.8kV S/S",
    assignedContracts: ["400044092"],
    avatar: "/images/avatars/khalid.jpg",
    tone: "amber",
  },
  {
    id: "staff-nasser",
    name: "Eng. Nasser Al-Subaie",
    title: "Project Manager — GOSP Underground Cable",
    department: "Project Management",
    email: "nasser.subaie@alojaimi.com",
    location: "Eastern Province",
    certification: "PMP · 115kV UG Cable",
    assignedContracts: ["4400021356"],
    avatar: "/images/avatars/nasser.jpg",
    tone: "sky",
  },
  {
    id: "staff-saad",
    name: "Eng. Saad Al-Mutairi",
    title: "Project Manager — Uthmaniyah OHTL Link",
    department: "Project Management",
    email: "saad.mutairi@alojaimi.com",
    location: "Uthmaniyah / Al-Ahsa",
    certification: "PMP · 115kV OHTL",
    assignedContracts: ["4400021719"],
    avatar: "/images/avatars/saad.jpg",
    tone: "emerald",
  },
];

export function resolveStaffProfile(name?: string | null, username?: string | null): StaffProfile | undefined {
  const u = (username || "").trim().toLowerCase();
  if (u) {
    const byUser = STAFF_DIRECTORY.find((s) => s.username?.toLowerCase() === u);
    if (byUser) return byUser;
  }
  const n = (name || "").trim().toLowerCase();
  if (!n) return undefined;
  return STAFF_DIRECTORY.find(
    (s) =>
      s.name.toLowerCase() === n ||
      n.includes(s.name.replace(/^eng\.\s*/i, "").toLowerCase()) ||
      s.name.toLowerCase().includes(n)
  );
}

export function getStaffForProject(contractNo?: string | null): StaffProfile[] {
  if (!contractNo) return STAFF_DIRECTORY.slice(0, 4);
  const assigned = STAFF_DIRECTORY.filter(
    (s) => s.department !== "Leadership" && s.assignedContracts.includes(contractNo)
  );
  if (assigned.length >= 4) return assigned.slice(0, 4);
  const fallbackIds = new Set(assigned.map((s) => s.id));
  const defaults = [
    STAFF_DIRECTORY.find((s) => s.id === "staff-ahmed"),
    STAFF_DIRECTORY.find((s) => s.id === "staff-faisal"),
    STAFF_DIRECTORY.find((s) => s.id === "staff-tariq"),
    STAFF_DIRECTORY.find((s) => s.id === "staff-safdar"),
  ].filter((s): s is StaffProfile => Boolean(s && !fallbackIds.has(s.id)));
  return [...assigned, ...defaults].slice(0, 4);
}
