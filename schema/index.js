/**
 * Schema exports for Sonic POS System
 * All schemas are in JSON Schema format and can be used for validation
 */

const fs = require('fs');
const path = require('path');

// Load all schema files
const schemaDir = __dirname;

const schemas = {
  product: require('./product.schema.json'),
  cart: require('./cart.schema.json'),
  sale: require('./sale.schema.json'),
  sale_return: require('./sale_return.schema.json'),
  sales: require('./sales.schema.json'),
};

/**
 * Get a specific schema by name
 * @param {string} schemaName - Name of the schema (product, cart, etc.)
 * @returns {Object|null} The schema object or null if not found
 */
function getSchema(schemaName) {
  return schemas[schemaName] || null;
}

/**
 * Get all available schemas
 * @returns {Object} Object containing all schemas
 */
function getAllSchemas() {
  return schemas;
}

/**
 * Get schema names
 * @returns {string[]} Array of schema names
 */
function getSchemaNames() {
  return Object.keys(schemas);
}

/**
 * Validate data against a schema (basic validation)
 * Note: For full validation, use a JSON Schema validator library like ajv
 * @param {string} schemaName - Name of the schema
 * @param {Object} data - Data to validate
 * @returns {Object} Validation result with isValid and errors
 */
function validate(schemaName, data) {
  const schema = getSchema(schemaName);
  if (!schema) {
    return {
      isValid: false,
      errors: [`Schema '${schemaName}' not found`]
    };
  }

  const errors = [];
  
  // Check required fields
  if (schema.required) {
    schema.required.forEach(field => {
      if (!(field in data)) {
        errors.push(`Missing required field: ${field}`);
      }
    });
  }

  // Basic type checking
  if (schema.properties) {
    Object.keys(schema.properties).forEach(field => {
      if (field in data) {
        const propSchema = schema.properties[field];
        const value = data[field];
        
        if (propSchema.type) {
          const expectedType = propSchema.type;
          const actualType = Array.isArray(value) ? 'array' : typeof value;
          
          if (expectedType === 'array' && !Array.isArray(value)) {
            errors.push(`Field '${field}' must be an array`);
          } else if (expectedType === 'integer' && actualType === 'number' && !Number.isInteger(value)) {
            errors.push(`Field '${field}' must be an integer`);
          } else if (expectedType !== 'array' && expectedType !== 'integer' && actualType !== expectedType) {
            errors.push(`Field '${field}' must be of type ${expectedType}, got ${actualType}`);
          }
          
          // Check minimum constraint
          if (propSchema.minimum !== undefined && value < propSchema.minimum) {
            errors.push(`Field '${field}' must be >= ${propSchema.minimum}, got ${value}`);
          }
          
          // Check maximum constraint
          if (propSchema.maximum !== undefined && value > propSchema.maximum) {
            errors.push(`Field '${field}' must be <= ${propSchema.maximum}, got ${value}`);
          }
          
          // Check minLength constraint for strings
          if (propSchema.minLength !== undefined && typeof value === 'string' && value.length < propSchema.minLength) {
            errors.push(`Field '${field}' must be at least ${propSchema.minLength} characters long`);
          }
          
          // Check maxLength constraint for strings
          if (propSchema.maxLength !== undefined && typeof value === 'string' && value.length > propSchema.maxLength) {
            errors.push(`Field '${field}' must be at most ${propSchema.maxLength} characters long`);
          }
          
          // Check enum constraint
          if (propSchema.enum && !propSchema.enum.includes(value)) {
            errors.push(`Field '${field}' must be one of: ${propSchema.enum.join(', ')}, got '${value}'`);
          }
        }
      }
    });
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

module.exports = {
  schemas,
  getSchema,
  getAllSchemas,
  getSchemaNames,
  validate
};
