const customerModel = require('../models/customerModel');

async function listCustomers(req, res) {
  const customers = await customerModel.listCustomers();
  return res.status(200).json(customers);
}

async function getCustomer(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid customer id.' });
  const customer = await customerModel.getCustomerById(id);
  if (!customer) return res.status(404).json({ message: 'Customer not found.' });
  return res.status(200).json(customer);
}

async function createCustomer(req, res) {
  const { name, email, phone, address } = req.body || {};
  if (!name || !email) {
    return res.status(400).json({ message: 'Name and email are required.' });
  }
  const customer = await customerModel.createCustomer({ name, email, phone, address }, req.user.id);
  return res.status(201).json({ message: 'Customer created.', customer });
}

async function updateCustomer(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid customer id.' });
  const { name, email, phone, address } = req.body || {};
  const customer = await customerModel.updateCustomer(id, { name, email, phone, address }, req.user.id);
  return res.status(200).json({ message: 'Customer updated.', customer });
}

async function deleteCustomer(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid customer id.' });
  const customer = await customerModel.softDeleteCustomer(id, req.user.id);
  return res.status(200).json({ message: 'Customer deleted.', customer });
}

module.exports = { listCustomers, getCustomer, createCustomer, updateCustomer, deleteCustomer };
