import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

// localStorageをwindow.storageのAPIに合わせてラップ
window.storage = {
  get: (key) => {
    return new Promise((resolve) => {
      const value = localStorage.getItem(key)
      if (value === null) throw new Error('Key not found')
      resolve({ key, value })
    })
  },
  set: (key, value) => {
    return new Promise((resolve) => {
      localStorage.setItem(key, value)
      resolve({ key, value })
    })
  },
  delete: (key) => {
    return new Promise((resolve) => {
      localStorage.removeItem(key)
      resolve({ key, deleted: true })
    })
  },
  list: (prefix = '') => {
    return new Promise((resolve) => {
      const keys = Object.keys(localStorage).filter(k => k.startsWith(prefix))
      resolve({ keys })
    })
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
