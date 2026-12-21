import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
const LoginPage = lazy(() => import("./pages/LoginPage"));
import { lazy, Suspense, useEffect, useState } from "react";
import { me } from "./features/auth.js";
import { useDispatch, useSelector } from "react-redux";
const HomePage = lazy(() => import("./pages/HomePage"));
import { setUserData } from "./redux/userSlice";
const Agents = lazy(() => import("./pages/Agents"));
const Integration = lazy(() => import("./pages/Integration"));
const CreateAgent = lazy(() => import("./pages/CreateAgent"));
import { setAgents } from "./redux/agentSlice";
import { getAllAgents } from "./features/agent";
const Pricing = lazy(() => import("./pages/Pricing"));

const App = () => {
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(true);
  const { userData } = useSelector((state) => state.user);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const data = await me();
        dispatch(setUserData(data || null));
      } catch {
        dispatch(setUserData(null));
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
  }, [dispatch]);

  useEffect(() => {
    const fetchAgent = async () => {
      try {
        const data = await getAllAgents();
        dispatch(setAgents(data));
      } catch (error) {
        console.error("Error fetching agents:", error);
      }
    };

    if (userData) {
      fetchAgent();
    }
  }, [userData, dispatch]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#121317] text-white">
        <p className="text-sm text-zinc-400">Loading...</p>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Suspense fallback={<p>Loading...</p>}>
      <Routes>
        <Route
          path="/login"
          element={
            userData ? (
              <Navigate to="/" replace />
            ) : (
              <LoginPage initialMode="signin" />
            )
          }
        />
        <Route
          path="/signin"
          element={
            userData ? (
              <Navigate to="/" replace />
            ) : (
              <LoginPage initialMode="signin" />
            )
          }
        />
        <Route
          path="/signup"
          element={
            userData ? (
              <Navigate to="/" replace />
            ) : (
              <LoginPage initialMode="signup" />
            )
          }
        />
        <Route
          path="/"
          element={userData ? <HomePage /> : <Navigate to="/login" replace />}
        />
        <Route
          path="/agents"
          element={userData ? <Agents /> : <Navigate to="/login" replace />}
        />
        <Route
          path="/integration"
          element={
            userData ? <Integration /> : <Navigate to="/login" replace />
          }
        />
        <Route
          path="/pricing"
          element={
            userData ? <Pricing /> : <Navigate to="/login" replace />
          }
        />
        <Route
          path="/agents/new"
          element={
            userData ? <CreateAgent /> : <Navigate to="/login" replace />
          }
        />
        <Route
          path="*"
          element={<Navigate to={userData ? "/" : "/login"} replace />}
        />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default App;
