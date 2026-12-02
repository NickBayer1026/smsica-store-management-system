const userModel = require('../models/userModel');

async function listUsers(req, res) {
  const users = await userModel.listUsers();
  return res.status(200).json(users);
}

async function createUser(req, res) {
  const { name, email, password, role, profile } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required.' });
  }

  const user = await userModel.createUserByAdmin(
    { name, email, password, role: role || 'user', profile: profile || {} },
    req.user.id
  );

  return res.status(201).json({
    message: 'User created.',
    user,
  });
}

async function updateUser(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ message: 'Invalid user id.' });
  }

  const { name, email, password, role, profile } = req.body || {};
  const user = await userModel.updateUser(id, { name, email, password, role, profile }, req.user.id);

  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }

  return res.status(200).json({
    message: 'User updated.',
    user,
  });
}

async function deleteUser(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ message: 'Invalid user id.' });
  }

  const user = await userModel.softDeleteUser(id, req.user.id);
  return res.status(200).json({
    message: 'User deleted.',
    user,
  });
}

module.exports = { listUsers, createUser, updateUser, deleteUser };
