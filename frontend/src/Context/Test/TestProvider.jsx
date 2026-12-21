import { MyTestContext } from "./TestContext.jsx";
import { MyTestReducer } from "./TestReducer.jsx";
import { useReducer } from "react";

export function MyTestProvider({ children }) {
  const [state, dispatch] = useReducer(MyTestReducer, undefined);

  const value = {
    state,
    dispatch,
  };

  return (
    <MyTestContext.Provider value={value}>{children}</MyTestContext.Provider>
  );
}
