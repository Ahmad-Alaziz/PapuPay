import PapayaMark from "./PapayaMark";
import "./papu-welcome.css";

export default function PapuWelcomeMark() {
  return (
    <span className="papu-welcome" aria-hidden="true">
      <PapayaMark className="papu-footer-fruit" />
    </span>
  );
}
