const express = require("express");
const fs = require("fs/promises");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3010;
const DB_PATH = path.join(__dirname, "data", "db.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

async function readDb() {
  const raw = await fs.readFile(DB_PATH, "utf8");
  return JSON.parse(raw);
}

async function writeDb(db) {
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2));
}

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

function requireRole(roles) {
  return async (req, res, next) => {
    const db = await readDb();
    const user = db.users.find((item) => item.id === req.header("x-user-id"));
    if (!user) return res.status(401).json({ error: "Login required." });
    if (!roles.includes(user.role)) return res.status(403).json({ error: "Permission denied for this role." });
    req.user = { id: user.id, name: user.name, role: user.role };
    next();
  };
}

function listWithSearch(items, req, fields) {
  const q = normalize(req.query.q);
  if (!q) return items;
  return items.filter((item) => fields.some((field) => normalize(item[field]).includes(q)));
}

app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  const db = await readDb();
  const user = db.users.find((item) => item.username === username && item.password === password);
  if (!user) return res.status(401).json({ error: "Invalid username or password." });
  res.json({ id: user.id, name: user.name, role: user.role });
});

app.get("/api/summary", requireRole(["admin", "clinician", "reception"]), async (req, res) => {
  const db = await readDb();
  res.json({
    doctors: db.doctors.length,
    patients: db.patients.length,
    diagnoses: db.diagnoses.length,
    departments: [...new Set(db.doctors.map((doctor) => doctor.department))].length
  });
});

app.get("/api/doctors", requireRole(["admin", "clinician", "reception"]), async (req, res) => {
  const db = await readDb();
  const doctors = listWithSearch(db.doctors, req, ["name", "specialty", "department", "contact"]);
  res.json(doctors.map((doctor) => ({
    ...doctor,
    patientCount: db.patients.filter((patient) => patient.doctorId === doctor.id).length
  })));
});

app.post("/api/doctors", requireRole(["admin"]), async (req, res) => {
  const db = await readDb();
  const doctor = { id: createId("doc"), ...req.body };
  db.doctors.push(doctor);
  await writeDb(db);
  res.status(201).json(doctor);
});

app.put("/api/doctors/:id", requireRole(["admin"]), async (req, res) => {
  const db = await readDb();
  const index = db.doctors.findIndex((doctor) => doctor.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Doctor not found." });
  db.doctors[index] = { ...db.doctors[index], ...req.body, id: req.params.id };
  await writeDb(db);
  res.json(db.doctors[index]);
});

app.delete("/api/doctors/:id", requireRole(["admin"]), async (req, res) => {
  const db = await readDb();
  if (db.patients.some((patient) => patient.doctorId === req.params.id)) {
    return res.status(409).json({ error: "This doctor has assigned patients." });
  }
  db.doctors = db.doctors.filter((doctor) => doctor.id !== req.params.id);
  await writeDb(db);
  res.json({ ok: true });
});

app.get("/api/patients", requireRole(["admin", "clinician", "reception"]), async (req, res) => {
  const db = await readDb();
  let patients = listWithSearch(db.patients, req, ["firstName", "lastName", "phone", "address", "gender"]);
  if (req.query.doctorId) patients = patients.filter((patient) => patient.doctorId === req.query.doctorId);
  res.json(patients.map((patient) => ({
    ...patient,
    doctor: db.doctors.find((doctor) => doctor.id === patient.doctorId) || null,
    diagnosisCount: db.diagnoses.filter((diagnosis) => diagnosis.patientId === patient.id).length
  })));
});

app.get("/api/patients/:id", requireRole(["admin", "clinician", "reception"]), async (req, res) => {
  const db = await readDb();
  const patient = db.patients.find((item) => item.id === req.params.id);
  if (!patient) return res.status(404).json({ error: "Patient not found." });
  res.json({
    ...patient,
    doctor: db.doctors.find((doctor) => doctor.id === patient.doctorId) || null,
    diagnoses: db.diagnoses.filter((diagnosis) => diagnosis.patientId === patient.id)
  });
});

app.post("/api/patients", requireRole(["admin", "reception"]), async (req, res) => {
  const db = await readDb();
  const patient = { id: createId("pat"), ...req.body };
  db.patients.push(patient);
  await writeDb(db);
  res.status(201).json(patient);
});

app.put("/api/patients/:id", requireRole(["admin", "clinician"]), async (req, res) => {
  const db = await readDb();
  const index = db.patients.findIndex((patient) => patient.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Patient not found." });
  db.patients[index] = { ...db.patients[index], ...req.body, id: req.params.id };
  await writeDb(db);
  res.json(db.patients[index]);
});

app.delete("/api/patients/:id", requireRole(["admin"]), async (req, res) => {
  const db = await readDb();
  db.patients = db.patients.filter((patient) => patient.id !== req.params.id);
  db.diagnoses = db.diagnoses.filter((diagnosis) => diagnosis.patientId !== req.params.id);
  await writeDb(db);
  res.json({ ok: true });
});

app.get("/api/diagnoses", requireRole(["admin", "clinician", "reception"]), async (req, res) => {
  const db = await readDb();
  let diagnoses = listWithSearch(db.diagnoses, req, ["icdCode", "description", "severity", "notes"]);
  if (req.query.patientId) diagnoses = diagnoses.filter((diagnosis) => diagnosis.patientId === req.query.patientId);
  res.json(diagnoses.map((diagnosis) => ({
    ...diagnosis,
    patient: db.patients.find((patient) => patient.id === diagnosis.patientId) || null
  })));
});

app.post("/api/diagnoses", requireRole(["admin", "clinician"]), async (req, res) => {
  const db = await readDb();
  const diagnosis = { id: createId("diag"), ...req.body };
  db.diagnoses.push(diagnosis);
  await writeDb(db);
  res.status(201).json(diagnosis);
});

app.put("/api/diagnoses/:id", requireRole(["admin", "clinician"]), async (req, res) => {
  const db = await readDb();
  const index = db.diagnoses.findIndex((diagnosis) => diagnosis.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Diagnosis not found." });
  db.diagnoses[index] = { ...db.diagnoses[index], ...req.body, id: req.params.id };
  await writeDb(db);
  res.json(db.diagnoses[index]);
});

app.delete("/api/diagnoses/:id", requireRole(["admin"]), async (req, res) => {
  const db = await readDb();
  db.diagnoses = db.diagnoses.filter((diagnosis) => diagnosis.id !== req.params.id);
  await writeDb(db);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`CareTrack MRMS running at http://localhost:${PORT}`);
});
