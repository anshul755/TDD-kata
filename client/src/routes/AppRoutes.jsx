import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from '../components/Layout.jsx';
import { Admin, Events, Home, Login, MyBookings, NotFound, Register } from '../pages/Pages.jsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="events" element={<Events />} />
        <Route path="bookings" element={<MyBookings />} />
        <Route path="admin" element={<Admin />} />
        <Route path="not-found" element={<NotFound />} />
        <Route path="*" element={<Navigate replace to="/not-found" />} />
      </Route>
    </Routes>
  );
}
