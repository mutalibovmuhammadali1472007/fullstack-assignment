const state = {
  user: JSON.parse(localStorage.getItem("caretrackUser") || "null"),
  doctors: [],
  patients: [],
  diagnoses: [],
  editing: null
};

const els = {
  loginView: document.getElementById("loginView"),
  appView: document.getElementById("appView"),
  loginForm: document.getElementById("loginForm"),
  loginError: document.getElementById("loginError"),
  userName: document.getElementById("userName"),
  userRole: document.getElementById("userRole"),
  pageTitle: document.getElementById("pageTitle"),
  toast: document.getElementById("toast"),
  dialog: document.getElementById("entityDialog"),
  form: document.getElementById("entityForm"),
  dialogTitle: document.getElementById("dialogTitle"),
  formFields: document.getElementById("formFields"),
  profileDialog: document.getElementById("profileDialog"),
  profileBody: document.getElementById("profileBody")
};

const api = async (url, options = {}) => {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-user-id": state.user?.id || "",
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Server error");
  return data;
};

function can(action) {
  const role = state.user?.role;
  const rules = {
    doctorCreate: role === "admin",
    doctorUpdate: role === "admin",
    doctorDelete: role === "admin",
    patientCreate: role === "admin" || role === "reception",
    patientUpdate: role === "admin" || role === "clinician",
    patientDelete: role === "admin",
    diagnosisCreate: role === "admin" || role === "clinician",
    diagnosisUpdate: role === "admin" || role === "clinician",
    diagnosisDelete: role === "admin"
  };
  return Boolean(rules[action]);
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function fullName(patient) {
  return `${patient.firstName} ${patient.lastName}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#039;"
  }[char]));
}

async function loadAll() {
  const [summary, doctors, patients, diagnoses] = await Promise.all([
    api("/api/summary"),
    api(`/api/doctors?q=${encodeURIComponent(document.getElementById("doctorSearch")?.value || "")}`),
    api(`/api/patients?q=${encodeURIComponent(document.getElementById("patientSearch")?.value || "")}&doctorId=${encodeURIComponent(document.getElementById("doctorFilter")?.value || "")}`),
    api(`/api/diagnoses?q=${encodeURIComponent(document.getElementById("diagnosisSearch")?.value || "")}&patientId=${encodeURIComponent(document.getElementById("patientFilter")?.value || "")}`)
  ]);
  state.doctors = doctors;
  state.patients = patients;
  state.diagnoses = diagnoses;
  renderSummary(summary);
  renderFilters();
  renderDoctors();
  renderPatients();
  renderDiagnoses();
}

function renderSummary(summary) {
  document.getElementById("statDoctors").textContent = summary.doctors;
  document.getElementById("statPatients").textContent = summary.patients;
  document.getElementById("statDiagnoses").textContent = summary.diagnoses;
  document.getElementById("statDepartments").textContent = summary.departments;
  document.getElementById("doctorCoverage").textContent = `${summary.departments} yo'nalish qamrab olingan`;
  document.getElementById("patientRatio").textContent = `${summary.doctors ? (summary.patients / summary.doctors).toFixed(1) : 0} bemor / shifokor`;
  document.getElementById("diagnosisRatio").textContent = `${summary.patients ? (summary.diagnoses / summary.patients).toFixed(1) : 0} yozuv / bemor`;

  document.getElementById("recentPatients").innerHTML = state.patients.slice(0, 5).map((patient) => {
    const initials = `${patient.firstName?.[0] || ""}${patient.lastName?.[0] || ""}`.toUpperCase();
    return `
      <div class="patient-row">
        <div class="patient-avatar">${escapeHtml(initials)}</div>
        <div>
          <strong>${escapeHtml(fullName(patient))}</strong>
          <span>${escapeHtml(patient.doctor?.name || "No doctor assigned")} | ${escapeHtml(patient.phone)}</span>
        </div>
        <div class="patient-count">${patient.diagnosisCount} dx</div>
      </div>
    `;
  }).join("") || "<p class='muted'>Hali bemor yo'q.</p>";

  renderDepartmentLoad();
  renderSeverityMix();
}

function renderDepartmentLoad() {
  const counts = state.doctors.reduce((acc, doctor) => {
    const patientCount = state.patients.filter((patient) => patient.doctorId === doctor.id).length;
    acc[doctor.department] = (acc[doctor.department] || 0) + patientCount;
    return acc;
  }, {});
  const max = Math.max(1, ...Object.values(counts));
  document.getElementById("departmentLoad").innerHTML = Object.entries(counts).map(([department, count]) => `
    <div class="dept-row">
      <div class="dept-top"><strong>${escapeHtml(department)}</strong><span>${count} bemor</span></div>
      <div class="dept-bar"><span style="width:${Math.max(12, (count / max) * 100)}%"></span></div>
    </div>
  `).join("") || "<p class='muted'>Bo'lim ma'lumoti yo'q.</p>";
}

function renderSeverityMix() {
  const labels = ["Mild", "Moderate", "Severe", "Critical"];
  const counts = labels.reduce((acc, label) => {
    acc[label] = state.diagnoses.filter((diagnosis) => diagnosis.severity === label).length;
    return acc;
  }, {});
  document.getElementById("severityMix").innerHTML = labels.map((label) => `
    <div class="severity-card">
      <span class="severity-${label}">${label}</span>
      <strong>${counts[label]}</strong>
    </div>
  `).join("");
}

function renderFilters() {
  const selectedDoctor = document.getElementById("doctorFilter").value;
  const selectedPatient = document.getElementById("patientFilter").value;
  document.getElementById("doctorFilter").innerHTML = `<option value="">Barcha shifokorlar</option>` +
    state.doctors.map((doctor) => `<option value="${doctor.id}">${escapeHtml(doctor.name)}</option>`).join("");
  document.getElementById("doctorFilter").value = selectedDoctor;
  document.getElementById("patientFilter").innerHTML = `<option value="">Barcha bemorlar</option>` +
    state.patients.map((patient) => `<option value="${patient.id}">${escapeHtml(fullName(patient))}</option>`).join("");
  document.getElementById("patientFilter").value = selectedPatient;
}

function renderDoctors() {
  document.getElementById("addDoctorBtn").disabled = !can("doctorCreate");
  document.getElementById("doctorsGrid").innerHTML = state.doctors.map((doctor) => `
    <article class="card">
      <span class="tag">${escapeHtml(doctor.department)}</span>
      <h3>${escapeHtml(doctor.name)}</h3>
      <div class="card-meta">
        <span>${escapeHtml(doctor.specialty)}</span>
        <span>${escapeHtml(doctor.contact)}</span>
        <span>${doctor.patientCount} biriktirilgan bemor</span>
      </div>
      <div class="actions">
        <button class="secondary" onclick="openDoctorForm('${doctor.id}')" ${!can("doctorUpdate") ? "disabled" : ""}>Tahrirlash</button>
        <button class="danger" onclick="deleteEntity('doctors','${doctor.id}')" ${!can("doctorDelete") ? "disabled" : ""}>O'chirish</button>
      </div>
    </article>
  `).join("") || "<p class='muted'>Shifokor topilmadi.</p>";
}

function renderPatients() {
  document.getElementById("addPatientBtn").disabled = !can("patientCreate");
  document.getElementById("patientsGrid").innerHTML = state.patients.map((patient) => `
    <article class="card">
      <span class="tag">${escapeHtml(patient.gender)}</span>
      <h3>${escapeHtml(fullName(patient))}</h3>
      <div class="card-meta">
        <span>Shifokor: ${escapeHtml(patient.doctor?.name || "Belgilanmagan")}</span>
        <span>Telefon: ${escapeHtml(patient.phone)}</span>
        <span>${patient.diagnosisCount} tashxis yozuvi</span>
      </div>
      <div class="actions">
        <button onclick="openProfile('${patient.id}')">Profil</button>
        <button class="secondary" onclick="openPatientForm('${patient.id}')" ${!can("patientUpdate") ? "disabled" : ""}>Tahrirlash</button>
        <button class="danger" onclick="deleteEntity('patients','${patient.id}')" ${!can("patientDelete") ? "disabled" : ""}>O'chirish</button>
      </div>
    </article>
  `).join("") || "<p class='muted'>Bemor topilmadi.</p>";
}

function renderDiagnoses() {
  document.getElementById("addDiagnosisBtn").disabled = !can("diagnosisCreate");
  document.getElementById("diagnosesGrid").innerHTML = `
    <table>
      <thead><tr><th>ICD</th><th>Tavsif</th><th>Bemor</th><th>Sana</th><th>Og'irlik</th><th>Amallar</th></tr></thead>
      <tbody>
        ${state.diagnoses.map((diagnosis) => `
          <tr>
            <td><strong>${escapeHtml(diagnosis.icdCode)}</strong></td>
            <td>${escapeHtml(diagnosis.description)}<br><span class="muted">${escapeHtml(diagnosis.notes || "")}</span></td>
            <td>${escapeHtml(diagnosis.patient ? fullName(diagnosis.patient) : "Noma'lum")}</td>
            <td>${escapeHtml(diagnosis.date)}</td>
            <td class="severity-${escapeHtml(diagnosis.severity)}">${escapeHtml(diagnosis.severity)}</td>
            <td class="actions">
              <button class="secondary" onclick="openDiagnosisForm('${diagnosis.id}')" ${!can("diagnosisUpdate") ? "disabled" : ""}>Tahrirlash</button>
              <button class="danger" onclick="deleteEntity('diagnoses','${diagnosis.id}')" ${!can("diagnosisDelete") ? "disabled" : ""}>O'chirish</button>
            </td>
          </tr>
        `).join("") || `<tr><td colspan="6">Tashxis topilmadi.</td></tr>`}
      </tbody>
    </table>`;
}

function fieldHtml(field, value = "") {
  const common = `name="${field.name}" ${field.required ? "required" : ""}`;
  if (field.type === "select") {
    return `<label>${field.label}<select ${common}>${field.options.map((item) => `<option value="${item.value}" ${item.value === value ? "selected" : ""}>${escapeHtml(item.label)}</option>`).join("")}</select></label>`;
  }
  if (field.type === "textarea") {
    return `<label class="full">${field.label}<textarea ${common} rows="3">${escapeHtml(value)}</textarea></label>`;
  }
  return `<label>${field.label}<input ${common} type="${field.type || "text"}" value="${escapeHtml(value)}"></label>`;
}

function openForm(type, item, fields) {
  state.editing = { type, id: item?.id || null };
  els.dialogTitle.textContent = item ? "Yozuvni tahrirlash" : "Yangi yozuv qo'shish";
  els.formFields.innerHTML = fields.map((field) => fieldHtml(field, item?.[field.name] || "")).join("");
  els.dialog.showModal();
}

window.openDoctorForm = (id = null) => openForm("doctors", state.doctors.find((item) => item.id === id), [
  { name: "name", label: "Ism", required: true },
  { name: "specialty", label: "Mutaxassislik", required: true },
  { name: "department", label: "Bo'lim", required: true },
  { name: "contact", label: "Aloqa", required: true }
]);

window.openPatientForm = (id = null) => openForm("patients", state.patients.find((item) => item.id === id), [
  { name: "firstName", label: "Ism", required: true },
  { name: "lastName", label: "Familiya", required: true },
  { name: "dob", label: "Tug'ilgan sana", type: "date", required: true },
  { name: "gender", label: "Jinsi", type: "select", options: [{ value: "Male", label: "Male" }, { value: "Female", label: "Female" }], required: true },
  { name: "phone", label: "Telefon", required: true },
  { name: "doctorId", label: "Biriktirilgan shifokor", type: "select", options: state.doctors.map((doctor) => ({ value: doctor.id, label: doctor.name })), required: true },
  { name: "address", label: "Manzil", type: "textarea", required: true }
]);

window.openDiagnosisForm = (id = null) => openForm("diagnoses", state.diagnoses.find((item) => item.id === id), [
  { name: "patientId", label: "Bemor", type: "select", options: state.patients.map((patient) => ({ value: patient.id, label: fullName(patient) })), required: true },
  { name: "icdCode", label: "ICD kodi", required: true },
  { name: "description", label: "Tavsif", required: true },
  { name: "severity", label: "Og'irlik", type: "select", options: ["Mild", "Moderate", "Severe", "Critical"].map((value) => ({ value, label: value })), required: true },
  { name: "date", label: "Sana", type: "date", required: true },
  { name: "notes", label: "Izoh", type: "textarea" }
]);

window.deleteEntity = async (type, id) => {
  if (!confirm("Ushbu yozuv o'chirilsinmi?")) return;
  try {
    await api(`/api/${type}/${id}`, { method: "DELETE" });
    await loadAll();
    toast("Yozuv o'chirildi.");
  } catch (error) {
    toast(error.message);
  }
};

window.openProfile = async (id) => {
  try {
    const patient = await api(`/api/patients/${id}`);
    document.getElementById("profileTitle").textContent = fullName(patient);
    els.profileBody.innerHTML = `
      <div class="profile-grid">
        <div><strong>Telefon</strong><br>${escapeHtml(patient.phone)}</div>
        <div><strong>Tug'ilgan sana</strong><br>${escapeHtml(patient.dob)}</div>
        <div><strong>Manzil</strong><br>${escapeHtml(patient.address)}</div>
        <div><strong>Shifokor</strong><br>${escapeHtml(patient.doctor?.name || "Belgilanmagan")} (${escapeHtml(patient.doctor?.specialty || "")})</div>
      </div>
      <h4>Tashxis tarixi</h4>
      ${patient.diagnoses.map((diagnosis) => `<div class="card"><strong>${escapeHtml(diagnosis.icdCode)} - ${escapeHtml(diagnosis.description)}</strong><span class="severity-${escapeHtml(diagnosis.severity)}">${escapeHtml(diagnosis.severity)}</span><p class="muted">${escapeHtml(diagnosis.notes || "")}</p></div>`).join("") || "<p class='muted'>Tashxis yozuvi yo'q.</p>"}
    `;
    els.profileDialog.showModal();
  } catch (error) {
    toast(error.message);
  }
};

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  els.loginError.textContent = "";
  try {
    const body = Object.fromEntries(new FormData(event.target).entries());
    state.user = await api("/api/login", { method: "POST", body: JSON.stringify(body) });
    localStorage.setItem("caretrackUser", JSON.stringify(state.user));
    await boot();
  } catch (error) {
    els.loginError.textContent = error.message;
  }
});

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(event.target).entries());
  const { type, id } = state.editing;
  try {
    await api(`/api/${type}${id ? `/${id}` : ""}`, {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(body)
    });
    els.dialog.close();
    await loadAll();
    toast("Ma'lumot saqlandi.");
  } catch (error) {
    toast(error.message);
  }
});

document.getElementById("closeDialog").onclick = () => els.dialog.close();
document.getElementById("cancelDialog").onclick = () => els.dialog.close();
document.getElementById("closeProfile").onclick = () => els.profileDialog.close();
document.getElementById("logoutBtn").onclick = () => {
  localStorage.removeItem("caretrackUser");
  state.user = null;
  boot();
};
document.getElementById("addDoctorBtn").onclick = () => openDoctorForm();
document.getElementById("addPatientBtn").onclick = () => openPatientForm();
document.getElementById("addDiagnosisBtn").onclick = () => openDiagnosisForm();
["doctorSearch", "patientSearch", "diagnosisSearch", "doctorFilter", "patientFilter"].forEach((id) => {
  document.getElementById(id).addEventListener("input", () => loadAll().catch((error) => toast(error.message)));
});
document.querySelectorAll(".nav-btn").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn, .view").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    document.getElementById(button.dataset.view).classList.add("active");
    els.pageTitle.textContent = button.textContent;
  });
});

async function boot() {
  if (!state.user) {
    els.loginView.classList.remove("hidden");
    els.appView.classList.add("hidden");
    return;
  }
  els.loginView.classList.add("hidden");
  els.appView.classList.remove("hidden");
  els.userName.textContent = state.user.name;
  els.userRole.textContent = state.user.role;
  await loadAll();
}

boot().catch((error) => toast(error.message));
