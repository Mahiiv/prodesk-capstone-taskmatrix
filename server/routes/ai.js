var express = require("express");
var jwt = require("jsonwebtoken");
var { z } = require("zod");
var { GoogleGenAI } = require("@google/genai");

var router = express.Router();

// if gemini ever says the model is not found, change this name
var modelName = "gemini-2.5-flash";

// rules for what react is allowed to send
var suggestSchema = z.object({
  title: z.string().min(1, "title is required").max(100, "title is too long"),
  description: z.string().max(500, "description is too long").optional()
});

// same token check as tasks.js, so only logged in users can use the ai
function checkToken(req, res, next) {
  var header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ success: false, message: "No token" });
  }
  var token = header.split(" ")[1];
  try {
    var decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Bad token" });
  }
}

// POST /api/ai/suggest - gives 3 to 5 sub-steps for a task
router.post("/suggest", checkToken, function (req, res) {
  // check the body first
  var result = suggestSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: result.error.issues[0].message
    });
  }

  // tell gemini to act like an api and only send json back
  var systemRule = "You are an API. You must respond ONLY with a valid, parsable JSON object matching this exact schema: {\"steps\": [\"string\", \"string\"]}. Give between 3 and 5 short sub-steps. Do not include markdown wrappers or backticks.";

  var prompt = "Task title: " + result.data.title;
  if (result.data.description) {
    prompt = prompt + ". Task description: " + result.data.description;
  }

  // the key stays here on the server, react never sees it
  var ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  ai.models.generateContent({
    model: modelName,
    contents: prompt,
    config: {
      systemInstruction: systemRule,
      responseMimeType: "application/json"
    }
  })
    .then(function (response) {
      // gemini sends back text, so turn it into a real object
      var data;
      try {
        data = JSON.parse(response.text);
      } catch (err) {
        return res.status(502).json({ success: false, message: "AI sent a bad answer, try again" });
      }

      // make sure we really got a list before sending it on
      if (!Array.isArray(data.steps)) {
        return res.status(502).json({ success: false, message: "AI sent a bad answer, try again" });
      }

      // only keep text steps, max 5
      var cleanSteps = data.steps
        .filter(function (step) {
          return typeof step === "string";
        })
        .slice(0, 5);

      res.json({ success: true, steps: cleanSteps });
    })
    .catch(function (err) {
      res.status(500).json({ success: false, message: "AI service failed" });
    });
});

module.exports = router;