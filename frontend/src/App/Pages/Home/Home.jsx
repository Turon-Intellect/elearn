import { Outlet, useMatch } from "react-router-dom";
import NavigateLog from "../../../utils/Navigations/navigateLog";
import Header from "./Header";
import FilterComponent from "./Filter";

function Home() {
const match = useMatch("/categories/courses/:id");
// s ks s ks l kl k m pp p gm gl gp 
  return (
    <>
      <NavigateLog />
      <div className="sticky top-0 z-50">
        <Header />
        { 
          match?
          <FilterComponent/>
          :""
        }
      </div>
      <Outlet/>
    </>
  );
}

export default Home;
