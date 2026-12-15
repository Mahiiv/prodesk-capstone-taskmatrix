// my dns was failing for atlas so forcing google dns

require('node:dns').setServers(['8.8.8.8', '8.8.4.4']);
// main server file, just connects to the db for now
require('dotenv').config();
var express = require('express');
var cors = require('cors');
var mongoose = require('mongoose');
var authRoutes = require('./routes/auth');
var aiRoutes = require("./routes/ai");

var app = express();
// only allow requests from the live frontend in production
var frontendUrl = 'https://prodesk-capstone-taskmatrix-phi.vercel.app';
app.use(cors({
  origin: function (origin, callback) {
    if (!origin || origin === frontendUrl) return callback(null, true);
    var err = new Error('Origin not allowed');
    err.status = 403;
    callback(err);
  }
}));
app.use(express.json());
app.use('/api/auth', authRoutes);
var taskRoutes = require("./routes/tasks");
app.use("/api/tasks", taskRoutes);

app.get('/', function (req, res) {
  res.send('taskmatrix server is running');
});

mongoose.connect(process.env.MONGO_URI).then(function () {
  console.log('mongodb connected');
  // if a route forgets try/catch, this catches it so server doesnt crash
app.use(function (err, req, res, next) {
  res.status(err.status === 403 ? 403 : 500).json({ success: false, message: err.status === 403 ? "Origin not allowed" : "Server error" });
});

// no route matched
app.use(function (req, res) {
  res.status(404).json({ success: false, message: "Route not found" });
});
  app.listen(process.env.PORT || 5000, function () {
    console.log('server running on port ' + (process.env.PORT || 5000));
  });
}).catch(function (err) {
  console.log('mongodb connection failed: ' + err.message);
});
app.use("/api/ai", aiRoutes);