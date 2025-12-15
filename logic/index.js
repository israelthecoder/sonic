/**
 * Logic module exports
 * Main entry point for all business logic managers
 */

const database = require('./database');
const productManager = require('./productManager');
const cartManager = require('./cartManager');
const salesManager = require('./salesManager');

module.exports = {
  database,
  productManager,
  cartManager,
  salesManager
};
