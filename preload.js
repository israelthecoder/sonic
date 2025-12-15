const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  // Product Manager methods
  productManager: {
    getAll: () => ipcRenderer.invoke('productManager.getAll'),
    getById: (id) => ipcRenderer.invoke('productManager.getById', id),
    create: (data) => ipcRenderer.invoke('productManager.create', data),
    update: (id, data) => ipcRenderer.invoke('productManager.update', id, data),
    delete: (id) => ipcRenderer.invoke('productManager.delete', id),
    updateQuantity: (id, quantity) => ipcRenderer.invoke('productManager.updateQuantity', id, quantity)
  },
  // Cart Manager methods
  cartManager: {
    create: () => ipcRenderer.invoke('cartManager.create'),
    getById: (id) => ipcRenderer.invoke('cartManager.getById', id),
    addItem: (cartId, productId, quantity) => ipcRenderer.invoke('cartManager.addItem', cartId, productId, quantity),
    updateItemQuantity: (cartId, productId, quantity) => ipcRenderer.invoke('cartManager.updateItemQuantity', cartId, productId, quantity),
    removeItem: (cartId, productId) => ipcRenderer.invoke('cartManager.removeItem', cartId, productId),
    clearCart: (cartId) => ipcRenderer.invoke('cartManager.clearCart', cartId)
  },
  // Sales Manager methods
  salesManager: {
    create: (cartId, customerName, paymentMethod) => ipcRenderer.invoke('salesManager.create', cartId, customerName, paymentMethod),
    getById: (id) => ipcRenderer.invoke('salesManager.getById', id),
    getAll: (options) => ipcRenderer.invoke('salesManager.getAll', options),
    processReturn: (saleId, returnItems, returnType, exchangeItems, reason) => ipcRenderer.invoke('salesManager.processReturn', saleId, returnItems, returnType, exchangeItems, reason),
    getSalesReport: (options) => ipcRenderer.invoke('salesManager.getSalesReport', options),
    delete: (id) => ipcRenderer.invoke('salesManager.delete', id)
  }
})