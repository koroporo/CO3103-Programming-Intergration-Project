import Header from "../components/Homepage/Header";
import { Outlet } from "react-router-dom";

export default function SiteLayout({ variant = "learner" }) {
  return (
    <>
      <Header variant={variant} />
      <Outlet />
    </>
  );
}
