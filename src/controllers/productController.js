const productModel = require('../models/productModel');

async function listProducts(req, res) {
  const category = req.query.category;
  const products = await productModel.listProducts({ category });
  return res.status(200).json(products);
}

async function getProduct(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid product id.' });

  const product = await productModel.getProductById(id);
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  return res.status(200).json(product);
}

async function createProduct(req, res) {
  const { name, price, stock, reorder_level, metadata } = req.body || {};
  if (!name || price === undefined) {
    return res.status(400).json({ message: 'Name and price are required.' });
  }

  const product = await productModel.createProduct(
    { name, price, stock, reorder_level, metadata },
    req.user.id
  );
  return res.status(201).json({ message: 'Product created.', product });
}

async function updateProduct(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid product id.' });

  const { name, price, stock, reorder_level, metadata } = req.body || {};
  const product = await productModel.updateProduct(
    id,
    { name, price, stock, reorder_level, metadata },
    req.user.id
  );
  return res.status(200).json({ message: 'Product updated.', product });
}

async function deleteProduct(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid product id.' });

  const product = await productModel.softDeleteProduct(id, req.user.id);
  return res.status(200).json({ message: 'Product deleted.', product });
}

async function restockProduct(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid product id.' });

  const quantity = Number(req.body?.quantity);
  if (!Number.isInteger(quantity)) {
    return res.status(400).json({ message: 'Quantity is required.' });
  }

  const result = await productModel.restockProduct(id, quantity, req.user.id);
  return res.status(200).json({ message: 'Product restocked.', stock: result.stock });
}

async function checkAvailability(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid product id.' });

  const quantity = Number(req.query.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) {
    return res.status(400).json({ message: 'Query parameter "quantity" must be a positive integer.' });
  }

  const available = await productModel.checkAvailability(id, quantity);
  return res.status(200).json({ product_id: id, quantity, available });
}

async function listLowStock(req, res) {
  const products = await productModel.listLowStock();
  return res.status(200).json(products);
}

module.exports = {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  restockProduct,
  checkAvailability,
  listLowStock,
};
