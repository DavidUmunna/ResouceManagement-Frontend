/**
 * The global interceptor is what turned a single 401 (from the inventory
 * "Add item" request) into a full logout + redirect. These tests document
 * exactly when it fires so that behaviour is not changed by accident.
 */
import axios from "axios";
import { setupSessionInterceptor } from "../../services/sessionInterceptor";

const replace = jest.fn();
let onRejected;
let setAuth;

function install(isAuthenticated = true) {
  setAuth = jest.fn();
  const cleanup = setupSessionInterceptor(() => isAuthenticated, setAuth);
  const [, rejected] = axios.interceptors.response.use.mock.calls.at(-1);
  onRejected = rejected;
  return cleanup;
}

const reject = (status) => onRejected(status ? { response: { status } } : { message: "Network Error" });

beforeAll(() => {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...window.location, pathname: "/inventory", replace },
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  window.location.pathname = "/inventory";
  localStorage.setItem("sessionId", "abc");
  localStorage.setItem("user", "{}");
  localStorage.setItem("auth", "true");
  axios.defaults.headers.common.Authorization = "Bearer abc";
});

afterEach(() => localStorage.clear());

describe("setupSessionInterceptor", () => {
  it("on a 401 while signed in: clears the session, marks signed out and redirects to /adminlogin", async () => {
    install(true);

    await expect(reject(401)).rejects.toEqual({ response: { status: 401 } });

    expect(localStorage.getItem("sessionId")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
    expect(localStorage.getItem("auth")).toBeNull();
    expect(axios.defaults.headers.common.Authorization).toBeUndefined();
    expect(setAuth).toHaveBeenCalledWith(false);
    expect(replace).toHaveBeenCalledWith("/adminlogin");
  });

  it.each([403, 404, 500])("does not log out on %i", async (status) => {
    install(true);

    await expect(reject(status)).rejects.toBeDefined();

    expect(replace).not.toHaveBeenCalled();
    expect(setAuth).not.toHaveBeenCalled();
    expect(localStorage.getItem("sessionId")).toBe("abc");
  });

  it("does not log out on a network error (no response)", async () => {
    install(true);
    await expect(reject()).rejects.toBeDefined();
    expect(replace).not.toHaveBeenCalled();
  });

  it("does not redirect when the user is not signed in", async () => {
    install(false);
    await expect(reject(401)).rejects.toBeDefined();
    expect(replace).not.toHaveBeenCalled();
  });

  it("does not redirect when already on the login page", async () => {
    window.location.pathname = "/adminlogin";
    install(true);
    await expect(reject(401)).rejects.toBeDefined();
    expect(replace).not.toHaveBeenCalled();
  });

  it("passes successful responses through and ejects on cleanup", () => {
    const cleanup = install(true);
    const [fulfilled] = axios.interceptors.response.use.mock.calls.at(-1);
    const res = { status: 200 };
    expect(fulfilled(res)).toBe(res);

    cleanup();
    expect(axios.interceptors.response.eject).toHaveBeenCalled();
  });
});
