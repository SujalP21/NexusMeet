import axios from "axios";
import { createContext, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import server from "../environment";

export const AuthContext = createContext({});
const client = axios.create({ baseURL: server + "/api/v1/users", timeout: 12000 });
const authHeaders = () => ({ headers: { Authorization: "Bearer " + localStorage.getItem("token") } });

export function AuthProvider({ children }) {
    const navigate = useNavigate();
    const data = useMemo(() => ({
        async handleRegister(name, username, password) {
            return (await client.post("/register", { name, username, password })).data.message;
        },
        async handleLogin(username, password) {
            const response = await client.post("/login", { username, password });
            localStorage.setItem("token", response.data.token);
            navigate("/home");
        },
        async logout() {
            try { await client.post("/logout", {}, authHeaders()); }
            finally { localStorage.removeItem("token"); navigate("/auth", { replace: true }); }
        },
        async getHistoryOfUser() {
            try { return (await client.get("/get_all_activity", authHeaders())).data; }
            catch (error) {
                if (error.response?.status === 401) {
                    localStorage.removeItem("token");
                    navigate("/auth", { replace: true });
                }
                throw error;
            }
        },
        addToUserHistory(meeting_code) {
            return client.post("/add_to_activity", { meeting_code }, authHeaders());
        },
        async getMyRecaps() {
            return (await client.get("/recaps", authHeaders())).data;
        },
        async getProfile() {
            const { data } = await client.get("/profile", authHeaders());
            if (typeof data?.username !== "string") throw new Error("Profile unavailable");
            return data;
        },
        async updateProfile(name) {
            return (await client.patch("/profile", { name }, authHeaders())).data;
        }
    }), [navigate]);
    return <AuthContext.Provider value={data}>{children}</AuthContext.Provider>;
}
