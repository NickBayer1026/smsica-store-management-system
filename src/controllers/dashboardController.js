const dashboardModel = require('../models/dashboardModel');

async function getDashboard(req, res) {
  const data = await dashboardModel.getDashboard();
  return res.status(200).json(data);
}

module.exports = { getDashboard };
