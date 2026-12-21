import { useReducer } from "react";
import { CatReducer } from "./CatReducer";
import { CatContext } from "./CatContext";

export function CatProvider({ children }) {
  const [ state, dispatch ]= useReducer(CatReducer,undefined);

  const value = {
    state,
    dispatch,
  };

  return (
    <CatContext.Provider value={value}>{children}</CatContext.Provider>
  );
}
