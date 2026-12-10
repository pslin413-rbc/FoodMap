import React from 'react'
import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import './styles.css'
import App from './App'
import { applyTheme, savedTheme } from './theme'

applyTheme(savedTheme())

createRoot(document.getElementById('root')).render(<App />)
