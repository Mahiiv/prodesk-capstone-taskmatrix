var express = require("express");
var jwt = require("jsonwebtoken");
var { z } = require("zod");
var Task = require("../models/Task");

var router = express.Router();

// rules for a task, checked before anything goes to mongo
var taskSchema = z.object({
  title: z.string().min(1, "title is required").max(100, "title is too long"),
  description: z.string().max(500, "description is too long").optional(),
  status: z.string().max(30).optional(),
  priority: z.string().max(30).optional()
});

// checks the token, same idea as sprint 14
function checkToken(req, res, next) {
  var header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ success: false, message: "No token" });
  }
  var token = header.split(" ")[1];
  try {
    var decoded = jwt.verify(token, process.env.JWT_SECRET);
    // this must match what you put inside jwt.sign in auth.js
    req.userId = decoded.id;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Bad token" });
  }
}

// CREATE
router.post("/", checkToken, function (req, res) {
  // check the body first
  var result = taskSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: result.error.issues[0].message
    });
  }

  var task = new Task({
    title: result.data.title,
    description: result.data.description,
    status: result.data.status,
    priority: result.data.priority,
    authorId: req.userId // comes from the token, not from the user
  });
  task.save()
    .then(function (saved) {
      res.status(201).json(saved);
    })
    .catch(function (err) {
      if (err.name === "CastError") {
        return res.status(400).json({ success: false, message: "Invalid id" });
      }
      res.status(500).json({ success: false, message: "Server error" });
    });
});

// READ (only my tasks)
router.get("/", checkToken, function (req, res) {
  Task.find({ authorId: req.userId })
    .then(function (tasks) {
      res.json(tasks);
    })
    .catch(function (err) {
      res.status(500).json({ success: false, message: "Server error" });
    });
});

// UPDATE
router.put("/:id", checkToken, function (req, res) {
  // check the body first
  var result = taskSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: result.error.issues[0].message
    });
  }

  Task.findById(req.params.id)
    .then(function (task) {
      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }
      // ownership check, not my task = 403
      if (task.authorId.toString() !== req.userId) {
        return res.status(403).json({ success: false, message: "Not your task" });
      }
      task.title = result.data.title;
      // only change these if they were sent, so defaults dont get wiped
      if (result.data.description !== undefined) {
        task.description = result.data.description;
      }
      if (result.data.status !== undefined) {
        task.status = result.data.status;
      }
      if (result.data.priority !== undefined) {
        task.priority = result.data.priority;
      }
      return task.save().then(function (updated) {
        res.json(updated);
      });
    })
    .catch(function (err) {
      if (err.name === "CastError") {
        return res.status(400).json({ success: false, message: "Invalid id" });
      }
      res.status(500).json({ success: false, message: "Server error" });
    });
});

// DELETE
router.delete("/:id", checkToken, function (req, res) {
  Task.findById(req.params.id)
    .then(function (task) {
      if (!task) {
        return res.status(404).json({ success: false, message: "Task not found" });
      }
      if (task.authorId.toString() !== req.userId) {
        return res.status(403).json({ success: false, message: "Not your task" });
      }
      return task.deleteOne().then(function () {
        res.json({ message: "Deleted", id: req.params.id });
      });
    })
    .catch(function (err) {
      if (err.name === "CastError") {
        return res.status(400).json({ success: false, message: "Invalid id" });
      }
      res.status(500).json({ success: false, message: "Server error" });
    });
});

module.exports = router;