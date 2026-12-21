import { useReducer } from "react";
import { ThemeReducer } from "./ThemeReducer";
import { ThemeContext } from "./ThemeContext";

export function ThemeProvider({ children }) {
  const [state, dispatch] = useReducer(ThemeReducer,localStorage.getItem("theme") || "light");

  const value = {
    state,
    dispatch,
  };

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
