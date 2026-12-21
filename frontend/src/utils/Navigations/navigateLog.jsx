import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

function NavigateLog() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let localD = null;

    try {
      localD = JSON.parse(localStorage.getItem("data"));
    } catch {
      localD = null;
    }

    if (!localD && location.pathname !== "/login") {
      navigate("/login");
    }
  }, [location.pathname, navigate]);

  return null;
}


export default NavigateLog;
