// The diet dashboard remains a browser-only experience because its profiles
// and trackers use device-local storage and native notification APIs.
// @ts-expect-error Vite bundles the existing JavaScript dashboard module.
import DietDashboard from "../diet-app/App.jsx";
import "../diet-app/styles.css";

export default DietDashboard;
