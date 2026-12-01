import { PapayaMark } from "./PapayaMark";
import "./papu-welcome.css";

export const PapuWelcomeMark = () => {
  return (
    <span className="papu-welcome" aria-hidden="true">
      <PapayaMark className="papu-footer-fruit" />
    </span>
  );
};
