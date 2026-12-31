var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_dotenv = __toESM(require("dotenv"), 1);
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_fs = __toESM(require("fs"), 1);
var import_vite = require("vite");
var import_app = require("firebase/app");
var import_firestore = require("firebase/firestore");
import_dotenv.default.config({ path: import_path.default.resolve(process.cwd(), ".env.local") });
import_dotenv.default.config({ path: import_path.default.resolve(process.cwd(), ".env") });
var fallbackJsonConfig = {};
try {
  const jsonPath = import_path.default.resolve(process.cwd(), "firebase-applet-config.json");
  if (import_fs.default.existsSync(jsonPath)) {
    fallbackJsonConfig = JSON.parse(import_fs.default.readFileSync(jsonPath, "utf-8"));
  }
} catch {
}
var firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || fallbackJsonConfig.apiKey || "",
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || fallbackJsonConfig.authDomain || "",
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || fallbackJsonConfig.projectId || "",
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || fallbackJsonConfig.storageBucket || "",
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || fallbackJsonConfig.messagingSenderId || "",
  appId: process.env.VITE_FIREBASE_APP_ID || fallbackJsonConfig.appId || "",
  firestoreDatabaseId: process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || fallbackJsonConfig.firestoreDatabaseId || ""
};
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json({ limit: "10mb" }));
var serverApp = null;
var serverDb = null;
function sanitizeServerData(obj) {
  if (obj === null || obj === void 0) return null;
  if (Array.isArray(obj)) return obj.filter((item) => item !== void 0).map(sanitizeServerData);
  if (typeof obj === "object" && !(obj instanceof Date)) {
    const res = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== void 0) res[k] = sanitizeServerData(v);
    }
    return res;
  }
  return obj;
}
try {
  const existingApps = (0, import_app.getApps)();
  const found = existingApps.find((a) => a.name === "server-side-grading-app");
  if (found) {
    serverApp = found;
  } else {
    serverApp = (0, import_app.initializeApp)(firebaseConfig, "server-side-grading-app");
  }
  serverDb = (0, import_firestore.getFirestore)(serverApp, firebaseConfig.firestoreDatabaseId || void 0);
} catch (e) {
  console.warn("[Server Init] Firebase serverApp init fallback:", e);
}
app.get(["/healthz", "/api/health"], (req, res) => {
  res.json({ status: "ok", service: "chem10-ai-server", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
});
app.get("/api/inspect-db", async (req, res) => {
  const result = {};
  const collections = ["users", "classes", "questions", "questionSets", "assignments", "submissions", "answerKeys"];
  for (const col of collections) {
    try {
      const snap = await (0, import_firestore.getDocs)((0, import_firestore.collection)(serverDb, col));
      result[col] = { count: snap.size, sample: snap.docs.slice(0, 3).map((d) => ({ id: d.id, ...d.data() })) };
    } catch (e) {
      result[col] = { error: e.message || String(e) };
    }
  }
  res.json(result);
});
app.post("/api/grade-submission", async (req, res) => {
  try {
    const {
      assignmentId,
      questionSetId,
      questionSetTitle,
      studentId,
      studentEmail,
      studentName,
      studentClass,
      attemptNumber,
      durationSeconds,
      answers,
      studentAnswers: rawStudentAnswers,
      questionIds
    } = req.body;
    if (!questionIds || !Array.isArray(questionIds) || questionIds.length === 0) {
      return res.status(400).json({ error: "Missing or invalid questionIds" });
    }
    if (!studentId || !studentEmail) {
      return res.status(400).json({ error: "Missing student identification" });
    }
    if (assignmentId && typeof assignmentId === "string" && assignmentId.trim().length > 0) {
      try {
        const assignDoc = await (0, import_firestore.getDoc)((0, import_firestore.doc)(serverDb, "assignments", assignmentId));
        if (assignDoc.exists()) {
          const assignData = assignDoc.data();
          const nowTs = Date.now();
          const startTs = assignData.startAt ? new Date(assignData.startAt).getTime() : 0;
          const endTs = assignData.endAt ? new Date(assignData.endAt).getTime() : assignData.deadline ? (/* @__PURE__ */ new Date(assignData.deadline + "T23:59:59")).getTime() : Infinity;
          if (assignData.status === "CLOSED" || assignData.status === "CANCELLED" || assignData.status === "ENDED" || nowTs > endTs) {
            return res.status(403).json({
              error: "Assignment is closed or expired",
              message: "B\xE0i giao n\xE0y \u0111\xE3 \u0111\xF3ng ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n n\u1ED9p b\xE0i. B\u1EA1n kh\xF4ng th\u1EC3 ti\u1EBFp t\u1EE5c n\u1ED9p b\xE0i."
            });
          }
          if (startTs > 0 && nowTs < startTs) {
            return res.status(403).json({
              error: "Assignment not yet open",
              message: "B\xE0i giao ch\u01B0a \u0111\u1EBFn th\u1EDDi gian m\u1EDF."
            });
          }
          if (assignData.excludedStudentEmails && Array.isArray(assignData.excludedStudentEmails) && assignData.excludedStudentEmails.includes(studentEmail)) {
            return res.status(403).json({
              error: "Student excluded",
              message: "H\u1ECDc sinh kh\xF4ng thu\u1ED9c danh s\xE1ch l\xE0m b\xE0i n\xE0y."
            });
          }
        } else if (assignmentId !== "assign-demo-1" && assignmentId !== "assign-demo-2") {
          return res.status(404).json({
            error: "Assignment not found",
            message: "B\xE0i giao kh\xF4ng t\u1ED3n t\u1EA1i ho\u1EB7c \u0111\xE3 b\u1ECB x\xF3a kh\u1ECFi h\u1EC7 th\u1ED1ng."
          });
        }
      } catch (checkErr) {
        console.warn("[Server Grading] Error verifying assignment doc:", checkErr);
      }
    }
    const studentAnswers = rawStudentAnswers || answers || {};
    let totalEarnedScore = 0;
    let fullyCorrectCount = 0;
    const details = [];
    const maxPointsPerQuestion = Number((10 / (questionIds.length || 1)).toFixed(3));
    const normalizeText = (val) => {
      if (val === null || val === void 0) return "";
      return String(val).trim().toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ");
    };
    const toBoolean = (val) => {
      if (typeof val === "boolean") return val;
      const s = String(val).trim().toLowerCase();
      return s === "true" || s === "\u0111\xFAng" || s === "dung" || s === "d" || s === "t" || s === "1";
    };
    const isNumericClose = (stu, ans) => {
      const cleanStu = stu.replace(/,/g, ".").replace(/\s/g, "");
      const cleanAns = ans.replace(/,/g, ".").replace(/\s/g, "");
      const numStu = parseFloat(cleanStu);
      const numAns = parseFloat(cleanAns);
      if (isNaN(numStu) || isNaN(numAns)) return false;
      const isPureStu = /^[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?$/.test(cleanStu);
      const isPureAns = /^[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?$/.test(cleanAns);
      if (isPureStu && isPureAns) {
        return Math.abs(numStu - numAns) < 1e-4;
      }
      return false;
    };
    const normalizeEquation = (val) => {
      return val.replace(/→|=>|-->|⇌|⇄/g, "->").replace(/\s+/g, "").toLowerCase();
    };
    const VERIFIED_DEMO_ANSWER_KEYS = {
      "demo-q1": {
        correctAnswer: "C",
        explanation: "Electron (e) mang \u0111i\u1EC7n t\xEDch \xE2m (-1,602 \xD7 10\u207B\xB9\u2079 C hay -1), proton (p) mang \u0111i\u1EC7n t\xEDch d\u01B0\u01A1ng (+1), neutron (n) kh\xF4ng mang \u0111i\u1EC7n.",
        type: "multiple_choice"
      },
      "demo-q2": {
        correctAnswer: "A",
        explanation: "V\u1EDBi Z = 11, c\xE1c electron \u0111\u01B0\u1EE3c ph\xE2n b\u1ED1 l\u1EA7n l\u01B0\u1EE3t theo th\u1EE9 t\u1EF1 m\u1EE9c n\u0103ng l\u01B0\u1EE3ng: 1s\xB2 2s\xB2 2p\u2076 3s\xB9.",
        type: "multiple_choice"
      },
      "demo-q3": {
        correctAnswer: [true, false, true, true],
        explanation: "\xDD b sai v\xEC S\u1ED1 kh\u1ED1i A = s\u1ED1 proton (Z) + s\u1ED1 neutron (N), electron n\u1EB1m \u1EDF l\u1EDBp v\u1ECF nguy\xEAn t\u1EED kh\xF4ng n\u1EB1m trong h\u1EA1t nh\xE2n.",
        type: "true_false"
      },
      "demo-q4": {
        correctAnswer: "B",
        explanation: "Trong c\xF9ng m\u1ED9t chu k\xEC, s\u1ED1 l\u1EDBp e kh\xF4ng \u0111\u1ED5i nh\u01B0ng \u0111i\u1EC7n t\xEDch h\u1EA1t nh\xE2n t\u0103ng d\u1EA7n, l\u1EF1c h\xFAt gi\u1EEFa h\u1EA1t nh\xE2n v\xE0 electron l\u1EDBp ngo\xE0i c\xF9ng t\u0103ng l\xE0m b\xE1n k\xEDnh nguy\xEAn t\u1EED gi\u1EA3m d\u1EA7n.",
        type: "multiple_choice"
      },
      "demo-q5": {
        correctAnswer: "MgCl2",
        explanation: "Ion Mg\xB2\u207A k\u1EBFt h\u1EE3p v\u1EDBi 2 ion Cl\u207B \u0111\u1EC3 t\u1EA1o th\xE0nh tinh th\u1EC3 h\u1EE3p ch\u1EA5t ion trung h\xF2a \u0111i\u1EC7n c\xF3 c\xF4ng th\u1EE9c MgCl\u2082.",
        type: "short_answer"
      },
      "demo-q6": {
        correctAnswer: "+6",
        explanation: "Trong H\u2082SO\u2084: H c\xF3 s\u1ED1 oxi h\xF3a +1, O c\xF3 s\u1ED1 oxi h\xF3a -2. G\u1ECDi x l\xE0 s\u1ED1 oxi h\xF3a c\u1EE7a S: 2*(+1) + x + 4*(-2) = 0 => 2 + x - 8 = 0 => x = +6.",
        type: "short_answer"
      },
      "demo-q7": {
        correctAnswer: "A",
        explanation: "Qu\xE1 tr\xECnh oxi h\xF3a: Fe\u2070 \u2192 Fe\xB3\u207A + 3e (nh\xE2n 1). Qu\xE1 tr\xECnh kh\u1EED: N\u207A\u2075 + 3e \u2192 N\u207A\xB2 (NO) (nh\xE2n 1). Ph\u01B0\u01A1ng tr\xECnh: Fe + 4HNO\u2083 \u2192 Fe(NO\u2083)\u2083 + NO + 2H\u2082O. T\u1ED5ng h\u1EC7 s\u1ED1 = 9.",
        type: "equation_balance"
      },
      "demo-q8": {
        correctAnswer: "B",
        explanation: "Ion Cl\u207B ph\u1EA3n \u1EE9ng v\u1EDBi dung d\u1ECBch AgNO\u2083 t\u1EA1o k\u1EBFt t\u1EE7a tr\u1EAFng b\u1EA1c chloride (AgCl): Ag\u207A + Cl\u207B \u2192 AgCl\u2193 (m\xE0u tr\u1EAFng).",
        type: "identification"
      },
      "demo-q9": {
        correctAnswer: "B",
        explanation: "Ph\u1EA3n \u1EE9ng \u0111\u1ED1t ch\xE1y than (C + O\u2082 \u2192 CO\u2082) l\xE0 ph\u1EA3n \u1EE9ng t\u1ECFa nhi\u1EC7t k\xE8m ph\xE1t s\xE1ng (\u0394rH\xB0\u2082\u2089\u2088 < 0).",
        type: "multiple_choice"
      },
      "demo-q10": {
        correctAnswer: "A",
        explanation: "\xC1p d\u1EE5ng c\xF4ng th\u1EE9c: \u0394rH\xB0\u2082\u2089\u2088 = [\u0394fH\xB0(CO\u2082) + 2*\u0394fH\xB0(H\u2082O)] - [\u0394fH\xB0(CH\u2084) + 2*\u0394fH\xB0(O\u2082)] = [-393,5 + 2*(-285,8)] - [-74,8 + 0] = -890,3 kJ.",
        type: "calculation"
      },
      "demo-q11": {
        correctAnswer: "B",
        explanation: "Khi gi\u1EA3m nhi\u1EC7t \u0111\u1ED9, t\u1ED1c \u0111\u1ED9 c\xE1c ph\u1EA3n \u1EE9ng sinh h\xF3a, th\u1ED1i r\u1EEFa v\xE0 ho\u1EA1t \u0111\u1ED9ng vi sinh v\u1EADt gi\u1EA3m m\u1EA1nh, gi\xFAp th\u1EE9c \u0103n l\xE2u h\u1ECFng.",
        type: "multiple_choice"
      },
      "demo-q12": {
        correctAnswer: [true, true, false, true],
        explanation: "a: \u0111\xFAng (t\u0103ng di\u1EC7n t\xEDch ti\u1EBFp x\xFAc); b: \u0111\xFAng (t\u0103ng nhi\u1EC7t \u0111\u1ED9 l\xE0m t\u0103ng t\u1ED1c \u0111\u1ED9); c: sai (gi\u1EA3m n\u1ED3ng \u0111\u1ED9 l\xE0m gi\u1EA3m t\u1ED1c \u0111\u1ED9); d: \u0111\xFAng (khu\u1EA5y l\xE0m t\u0103ng t\u1EA7n s\u1ED1 va ch\u1EA1m hi\u1EC7u qu\u1EA3).",
        type: "true_false"
      }
    };
    const embeddedMap = /* @__PURE__ */ new Map();
    if (questionSetId) {
      try {
        const qSetDoc = await (0, import_firestore.getDoc)((0, import_firestore.doc)(serverDb, "questionSets", questionSetId));
        if (qSetDoc.exists()) {
          const qsData = qSetDoc.data();
          if (Array.isArray(qsData.questions)) {
            qsData.questions.forEach((q) => {
              if (q && q.id) {
                const rawKey = q.correctAnswer !== void 0 ? q.correctAnswer : q.answer !== void 0 ? q.answer : q.key !== void 0 ? q.key : q.shortAnswer;
                if (rawKey !== void 0 && rawKey !== null) {
                  embeddedMap.set(q.id, {
                    correctAnswer: rawKey,
                    explanation: q.explanation || "",
                    type: q.type || "multiple_choice"
                  });
                }
              }
            });
          }
        }
      } catch (qSetErr) {
        console.warn("[Server Grading] Pre-fetch questionSet error:", qSetErr);
      }
    }
    const questionsToFetch = questionIds.filter((qId) => !embeddedMap.has(qId) && !VERIFIED_DEMO_ANSWER_KEYS[qId]);
    const fetchedKeysMap = /* @__PURE__ */ new Map();
    if (questionsToFetch.length > 0) {
      await Promise.all(
        questionsToFetch.map(async (qId) => {
          let correctAnswer = null;
          let explanation = "";
          let qType = "multiple_choice";
          let source = "unknown";
          try {
            const [keyDoc, qDoc] = await Promise.all([
              (0, import_firestore.getDoc)((0, import_firestore.doc)(serverDb, "answerKeys", qId)).catch(() => null),
              (0, import_firestore.getDoc)((0, import_firestore.doc)(serverDb, "questions", qId)).catch(() => null)
            ]);
            if (keyDoc && keyDoc.exists()) {
              const data = keyDoc.data();
              const rawKey = data.correctAnswer !== void 0 ? data.correctAnswer : data.answer !== void 0 ? data.answer : data.key !== void 0 ? data.key : data.correct_answer !== void 0 ? data.correct_answer : data.shortAnswer;
              if (rawKey !== void 0 && rawKey !== null) {
                correctAnswer = rawKey;
                explanation = data.explanation || "";
                source = "firestore.answerKeys";
              }
            }
            if (qDoc && qDoc.exists()) {
              const data = qDoc.data();
              if (data.type) qType = data.type;
              const rawQAnswer = data.correctAnswer !== void 0 ? data.correctAnswer : data.answer !== void 0 ? data.answer : data.key !== void 0 ? data.key : data.correct_answer !== void 0 ? data.correct_answer : data.shortAnswer;
              if (correctAnswer === null && rawQAnswer !== void 0 && rawQAnswer !== null) {
                correctAnswer = rawQAnswer;
                explanation = data.explanation || "";
                source = "firestore.questions";
              }
            }
          } catch (fetchErr) {
            console.warn(`[Server Grading] Error fetching key/question for ${qId}:`, fetchErr);
          }
          if (correctAnswer !== null) {
            fetchedKeysMap.set(qId, { correctAnswer, explanation, type: qType, source });
          }
        })
      );
    }
    for (const qId of questionIds) {
      let correctAnswer = null;
      let explanation = "";
      let qType = "multiple_choice";
      let answerKeySource = "unknown";
      if (embeddedMap.has(qId)) {
        const item = embeddedMap.get(qId);
        correctAnswer = item.correctAnswer;
        explanation = item.explanation;
        qType = item.type;
        answerKeySource = "embedded_questions";
      } else if (fetchedKeysMap.has(qId)) {
        const item = fetchedKeysMap.get(qId);
        correctAnswer = item.correctAnswer;
        explanation = item.explanation;
        qType = item.type;
        answerKeySource = item.source;
      } else if (VERIFIED_DEMO_ANSWER_KEYS[qId]) {
        const demoEntry = VERIFIED_DEMO_ANSWER_KEYS[qId];
        correctAnswer = demoEntry.correctAnswer;
        explanation = demoEntry.explanation;
        qType = demoEntry.type || "multiple_choice";
        answerKeySource = "verified_demo_fallback";
      }
      if (correctAnswer === null || correctAnswer === void 0) {
        correctAnswer = "";
      }
      const stuAns = studentAnswers[qId];
      let isCorrect = false;
      let scoreRatio = 0;
      let subDetails = void 0;
      const isChoiceAnswer = typeof correctAnswer === "string" && ["A", "B", "C", "D"].includes(correctAnswer.trim().toUpperCase());
      if (qType === "true_false" || Array.isArray(correctAnswer) && typeof correctAnswer[0] === "boolean") {
        const stuArr = Array.isArray(stuAns) ? stuAns : [];
        const corrArr = Array.isArray(correctAnswer) ? correctAnswer : String(correctAnswer).split(/[,;|]/).map((s) => s.trim());
        subDetails = corrArr.map((corrItem, idx) => {
          const corrBool = toBoolean(corrItem);
          const stuVal = stuArr[idx];
          const stuBool = stuVal !== void 0 ? toBoolean(stuVal) : null;
          const isMatch = stuBool !== null && stuBool === corrBool;
          return {
            index: idx,
            label: ["a", "b", "c", "d"][idx] || `${idx + 1}`,
            studentVal: stuBool,
            correctVal: corrBool,
            isMatch
          };
        });
        const matchCount = subDetails.filter((s) => s.isMatch).length;
        const totalItems = corrArr.length || 4;
        if (totalItems === 4) {
          if (matchCount === 1) scoreRatio = 0.1;
          else if (matchCount === 2) scoreRatio = 0.25;
          else if (matchCount === 3) scoreRatio = 0.5;
          else if (matchCount === 4) scoreRatio = 1;
          else scoreRatio = 0;
        } else {
          scoreRatio = matchCount / totalItems;
        }
        isCorrect = matchCount === totalItems;
      } else if (qType === "multiple_choice" || isChoiceAnswer) {
        const cleanStu = String(stuAns || "").trim().toUpperCase();
        const cleanAns = String(correctAnswer || "").trim().toUpperCase();
        const matchStu = cleanStu.match(/^[A-D]/)?.[0] || cleanStu;
        const matchAns = cleanAns.match(/^[A-D]/)?.[0] || cleanAns;
        isCorrect = matchStu !== "" && matchStu === matchAns;
        scoreRatio = isCorrect ? 1 : 0;
      } else if (qType === "fill_in_blank" || Array.isArray(correctAnswer) && correctAnswer.length > 0 && typeof correctAnswer[0] === "string") {
        const matchSingleBlank = (rawStuVal, rawCorrVal) => {
          const rawStu = normalizeText(rawStuVal);
          if (!rawStu) return false;
          const acceptable = String(rawCorrVal || "").split(/[|/]/).map(normalizeText).filter(Boolean);
          for (const ansItem of acceptable) {
            if (rawStu.replace(/\s+/g, "") === ansItem.replace(/\s+/g, "")) return true;
            if (isNumericClose(rawStu, ansItem)) return true;
            if (normalizeEquation(rawStu) === normalizeEquation(ansItem)) return true;
          }
          return false;
        };
        const corrList = Array.isArray(correctAnswer) ? correctAnswer.map((c) => String(c ?? "").trim()) : String(correctAnswer || "").split(";").map((s) => s.trim()).filter(Boolean);
        const stuList = Array.isArray(stuAns) ? stuAns.map((s) => String(s ?? "").trim()) : [String(stuAns ?? "").trim()];
        if (corrList.length > 1) {
          subDetails = corrList.map((corrItem, idx) => {
            const stuItem = stuList[idx] ?? "";
            const isMatch = matchSingleBlank(stuItem, corrItem);
            return {
              index: idx,
              label: `\xD4 ${idx + 1}`,
              studentVal: stuItem || null,
              correctVal: corrItem,
              isMatch
            };
          });
          const matchCount = subDetails.filter((s) => s.isMatch).length;
          scoreRatio = matchCount / corrList.length;
          isCorrect = matchCount === corrList.length;
        } else {
          const singleCorr = corrList[0] ?? String(correctAnswer ?? "");
          const singleStu = stuList[0] ?? "";
          isCorrect = matchSingleBlank(singleStu, singleCorr);
          scoreRatio = isCorrect ? 1 : 0;
        }
      } else {
        const rawStu = normalizeText(stuAns);
        const acceptableAnswers = Array.isArray(correctAnswer) ? correctAnswer.map(normalizeText) : String(correctAnswer || "").split(/[;|]/).map(normalizeText).filter(Boolean);
        if (acceptableAnswers.length === 0 && correctAnswer !== null) {
          acceptableAnswers.push(normalizeText(correctAnswer));
        }
        for (const ansItem of acceptableAnswers) {
          if (rawStu.replace(/\s+/g, "") === ansItem.replace(/\s+/g, "")) {
            isCorrect = true;
            break;
          }
          if (isNumericClose(rawStu, ansItem)) {
            isCorrect = true;
            break;
          }
          if (normalizeEquation(rawStu) === normalizeEquation(ansItem)) {
            isCorrect = true;
            break;
          }
          const stuNumMatch = rawStu.match(/^([-+]?\d*[.,]?\d+)/);
          const ansNumMatch = ansItem.match(/^([-+]?\d*[.,]?\d+)/);
          if (stuNumMatch && ansNumMatch && isNumericClose(stuNumMatch[1], ansNumMatch[1])) {
            isCorrect = true;
            break;
          }
        }
        scoreRatio = isCorrect ? 1 : 0;
      }
      if (isCorrect) fullyCorrectCount++;
      const earnedItemScore = Number((maxPointsPerQuestion * scoreRatio).toFixed(2));
      totalEarnedScore += earnedItemScore;
      console.log(
        `[CHEM10 GRADING]
questionId: ${qId}
source: ${answerKeySource}
correctAnswer: ${JSON.stringify(correctAnswer)}
studentAnswer: ${JSON.stringify(stuAns)}
result: ${isCorrect ? "CORRECT" : "INCORRECT"}
score: ${earnedItemScore}`
      );
      details.push({
        questionId: qId,
        isCorrect,
        scoreRatio,
        score: earnedItemScore,
        studentAnswer: stuAns !== void 0 ? stuAns : null,
        correctAnswer,
        explanation,
        subDetails: subDetails || null
      });
    }
    const finalScore = Number(Math.min(10, Math.max(0, totalEarnedScore)).toFixed(1));
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const submissionRecord = {
      assignmentId: assignmentId || "",
      questionSetId: questionSetId || "",
      questionSetTitle: questionSetTitle || "B\xE0i ki\u1EC3m tra H\xF3a 10",
      studentId,
      studentEmail,
      studentName: studentName || studentEmail.split("@")[0] || "H\u1ECDc sinh",
      studentClass: studentClass || "",
      attemptNumber: attemptNumber || 1,
      startedAt: new Date(Date.now() - (durationSeconds || 0) * 1e3).toISOString(),
      submittedAt: now,
      durationSeconds: durationSeconds || 0,
      answers: studentAnswers,
      score: finalScore,
      totalQuestions: questionIds.length,
      correctCount: fullyCorrectCount,
      incorrectCount: questionIds.length - fullyCorrectCount,
      wrongCount: questionIds.length - fullyCorrectCount,
      details,
      status: "submitted"
    };
    let submissionId = "sub-" + Date.now();
    try {
      const subDocRef = await (0, import_firestore.addDoc)((0, import_firestore.collection)(serverDb, "submissions"), sanitizeServerData(submissionRecord));
      submissionId = subDocRef.id;
      console.log(`[Server Grading] L\u01B0u submission th\xE0nh c\xF4ng v\xE0o Firestore: ${submissionId}`);
    } catch (saveErr) {
      console.warn("[Server Grading] L\u01B0u submission v\xE0o Firestore g\u1EB7p l\u1ED7i (fallback sang client):", saveErr);
    }
    return res.json({
      success: true,
      submissionId,
      score: finalScore,
      totalQuestions: questionIds.length,
      correctCount: fullyCorrectCount,
      wrongCount: questionIds.length - fullyCorrectCount,
      details,
      submission: {
        id: submissionId,
        ...submissionRecord
      },
      evaluatedAt: now
    });
  } catch (error) {
    console.error("[Server Grading] Error evaluating submission:", error);
    return res.status(500).json({ error: "Server grading failed", message: error?.message });
  }
});
app.post("/api/migrate-database", async (req, res) => {
  try {
    const qSnap = await (0, import_firestore.getDocs)((0, import_firestore.collection)(serverDb, "questions"));
    let migratedCount = 0;
    for (const d of qSnap.docs) {
      const data = d.data();
      if (data.correctAnswer !== void 0 || data.explanation !== void 0) {
        await (0, import_firestore.setDoc)((0, import_firestore.doc)(serverDb, "answerKeys", d.id), {
          questionId: d.id,
          correctAnswer: data.correctAnswer !== void 0 ? data.correctAnswer : "",
          explanation: data.explanation || "",
          createdAt: data.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        });
        await (0, import_firestore.updateDoc)((0, import_firestore.doc)(serverDb, "questions", d.id), {
          correctAnswer: (0, import_firestore.deleteField)(),
          explanation: (0, import_firestore.deleteField)()
        });
        migratedCount++;
      }
    }
    return res.json({
      success: true,
      totalQuestions: qSnap.size,
      migratedCount,
      message: `Successfully migrated ${migratedCount} questions into separate answerKeys collection.`
    });
  } catch (err) {
    console.error("[Migration Error]:", err);
    return res.status(500).json({ error: "Migration failed", message: err?.message });
  }
});
app.post("/api/seed-demo-data", async (req, res) => {
  try {
    const qSnap = await (0, import_firestore.getDocs)((0, import_firestore.collection)(serverDb, "questions"));
    const akSnap = await (0, import_firestore.getDocs)((0, import_firestore.collection)(serverDb, "answerKeys"));
    return res.json({
      success: true,
      questionsCount: qSnap.size,
      answerKeysCount: akSnap.size,
      message: "Seed data status checked."
    });
  } catch (err) {
    return res.status(500).json({ error: "Seed check failed", message: err?.message });
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    let distPath = import_path.default.join(process.cwd(), "dist");
    if (!import_fs.default.existsSync(import_path.default.join(distPath, "index.html"))) {
      const altDist = import_path.default.resolve(__dirname, "..", "dist");
      if (import_fs.default.existsSync(import_path.default.join(altDist, "index.html"))) {
        distPath = altDist;
      } else if (import_fs.default.existsSync(import_path.default.join(__dirname, "index.html"))) {
        distPath = __dirname;
      }
    }
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        return next();
      }
      const indexPath = import_path.default.join(distPath, "index.html");
      if (import_fs.default.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Application static files not found. Please rebuild the project.");
      }
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
