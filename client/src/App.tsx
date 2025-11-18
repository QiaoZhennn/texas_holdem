import { BrowserRouter, Route, Routes } from 'react-router-dom'
import LobbyPage from './pages/Lobby'
import TablePage from './pages/Table'
import './App.css'

const App = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<LobbyPage />} />
      <Route path="/table/:roomCode" element={<TablePage />} />
    </Routes>
  </BrowserRouter>
)

export default App
