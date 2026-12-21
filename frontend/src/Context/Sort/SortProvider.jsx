import { useReducer } from "react";
import { SortReducer } from "./SortReducer";
import { SortContext } from "./SortContext";

export function SortProvider({ children }) {
  const [ state, dispatch ]= useReducer(SortReducer,undefined);

  const value = {
    state,
    dispatch,
  };

  return (
    <SortContext.Provider value={value}>{children}</SortContext.Provider>
  );
}
