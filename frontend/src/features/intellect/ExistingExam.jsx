import { useContext } from "react";
import { MyTestContext } from "../../Context/Test/TestContext.jsx";
import ProtectedExam from "./ProtectedExam.jsx";
export default function ExistingExam() {
  const { state } = useContext(MyTestContext);
  return <main className="min-h-screen p-4 md:p-10"><ProtectedExam source={state?.mode === "category" ? "category" : "section"} sourceId={state?.quiz_id ?? state?.id} /></main>;
}
