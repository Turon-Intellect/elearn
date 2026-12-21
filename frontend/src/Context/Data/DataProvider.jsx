import { MyDataContext } from "./DataContext.jsx";
import { MyDataReducer } from "./DataReducer.jsx";
import { useReducer } from "react";

export function MyDataProvider({ children }) {
  const [state, dispatch] = useReducer(MyDataReducer, undefined);

  const value = {
    state,
    dispatch,
  };

  return (
    <MyDataContext.Provider value={value}>{children}</MyDataContext.Provider>
  );
}
