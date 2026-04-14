function getOrCreateSheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);

  if (!sheet) {
    sheet = ss.insertSheet(name);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }

  return sheet;
}

function getStudentsSheet_() {
  return getOrCreateSheet_("Alunos", [
    "ID",
    "Nome",
    "RA",
    "Sala",
    "Escola",
    "DataCadastro",
    "Ativo"
  ]);
}

function getAttendanceSheet_() {
  return getOrCreateSheet_("Presencas", [
    "Data",
    "HoraServidor",
    "ID",
    "Nome",
    "RA",
    "Sala",
    "Escola",
    "Origem",
    "Status"
  ]);
}

function jsonObject_(obj) {
  return obj;
}

function jsonp_(callback, obj) {
  const safeCallback = String(callback || "").replace(/[^\w.$]/g, "");
  const body = safeCallback ? safeCallback + "(" + JSON.stringify(obj) + ");" : JSON.stringify(obj);
  return ContentService
    .createTextOutput(body)
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function findStudentById_(studentId) {
  const sheet = getStudentsSheet_();
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(studentId) && String(data[i][6]).toUpperCase() !== "NÃO") {
      return {
        row: i + 1,
        id: String(data[i][0]),
        nome: String(data[i][1]),
        ra: String(data[i][2]),
        sala: String(data[i][3]),
        escola: String(data[i][4]),
        dataCadastro: data[i][5]
      };
    }
  }
  return null;
}

function findStudentByRa_(ra) {
  const sheet = getStudentsSheet_();
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][2]) === String(ra) && String(data[i][6]).toUpperCase() !== "NÃO") {
      return {
        row: i + 1,
        id: String(data[i][0]),
        nome: String(data[i][1]),
        ra: String(data[i][2]),
        sala: String(data[i][3]),
        escola: String(data[i][4]),
        dataCadastro: data[i][5]
      };
    }
  }
  return null;
}

function hasAttendanceToday_(studentId, dateKey) {
  const sheet = getAttendanceSheet_();
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(dateKey) && String(data[i][2]) === String(studentId)) {
      return {
        row: i + 1,
        horaServidor: data[i][1]
      };
    }
  }
  return null;
}

function currentDateKey_() {
  return Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd");
}

function currentTime_() {
  return Utilities.formatDate(new Date(), "America/Sao_Paulo", "HH:mm:ss");
}

function handleRegisterStudent_(e) {
  const studentId = String(e.parameter.id || "").trim();
  const nome = String(e.parameter.nome || "").trim();
  const ra = String(e.parameter.ra || "").trim();
  const sala = String(e.parameter.sala || "").trim();
  const escola = String(e.parameter.escola || "").trim();

  if (!studentId || !nome || !ra || !sala) {
    return jsonObject_({ ok: false, message: "Dados do aluno incompletos." });
  }

  const existingByRa = findStudentByRa_(ra);
  if (existingByRa) {
    return jsonObject_({ ok: false, message: "Já existe um aluno cadastrado com esse RA." });
  }

  const sheet = getStudentsSheet_();
  sheet.appendRow([
    studentId,
    nome,
    ra,
    sala,
    escola,
    new Date(),
    "SIM"
  ]);

  return jsonObject_({
    ok: true,
    message: "Aluno cadastrado com sucesso na aba Alunos.",
    student: {
      id: studentId,
      nome: nome,
      ra: ra,
      sala: sala,
      escola: escola
    }
  });
}

function handleRegisterAttendance_(e) {
  const studentId = String(e.parameter.studentId || "").trim();
  const origem = String(e.parameter.origem || "QR Code").trim();
  const escolaInformada = String(e.parameter.escola || "").trim();

  if (!studentId) {
    return jsonObject_({ ok: false, message: "ID do aluno não informado." });
  }

  const student = findStudentById_(studentId);
  if (!student) {
    return jsonObject_({
      ok: false,
      status: "nao_encontrado",
      message: "Aluno não encontrado na aba Alunos."
    });
  }

  const dateKey = currentDateKey_();
  const existing = hasAttendanceToday_(student.id, dateKey);

  if (existing) {
    return jsonObject_({
      ok: true,
      status: "ja_registrada",
      message: "A presença de hoje já foi registrada para este aluno.",
      date: dateKey,
      time: currentTime_(),
      student: student
    });
  }

  const attendanceSheet = getAttendanceSheet_();
  attendanceSheet.appendRow([
    dateKey,
    new Date(),
    student.id,
    student.nome,
    student.ra,
    student.sala,
    escolaInformada || student.escola,
    origem,
    "PRESENTE"
  ]);

  return jsonObject_({
    ok: true,
    status: "presente",
    message: "Presença registrada com sucesso.",
    date: dateKey,
    time: currentTime_(),
    student: student
  });
}

function doGet(e) {
  const callback = e.parameter.callback;
  try {
    const action = String(e.parameter.action || "").trim();
    let result;

    if (action === "registerStudent") {
      result = handleRegisterStudent_(e);
    } else if (action === "registerAttendance") {
      result = handleRegisterAttendance_(e);
    } else {
      result = { ok: false, message: "Ação inválida." };
    }

    return jsonp_(callback, result);
  } catch (err) {
    return jsonp_(callback, { ok: false, message: String(err) });
  }
}
