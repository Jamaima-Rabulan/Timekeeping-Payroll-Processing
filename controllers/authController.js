
import { clearSessionCookie } from "../middleware/auth.js";

const HR_AUTH_URL = process.env.HR_AUTH_URL || "http://10.0.25.2:3002";

export const loginPage = (req, res) => {
    if (req.session?.hrToken) {
        return res.redirect("/");
    }

    res.render("login", {
        title: "Login",
        error: null,
        email: ""
    });
};

export const login = async (req, res, next) => {
    try {
        const email = String(req.body.email || "").trim();
        const password = String(req.body.password || "");

        if (!email || !password) {
            return res.status(400).render("login", {
                title: "Login",
                error: "Enter your HR email and password.",
                email
            });
        }

        let response;

        try {
            response = await fetch(`${HR_AUTH_URL}/api/auth/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify({ email, password })
            });
        } catch (error) {
            console.error("HR authentication connection error:", error.message);

            return res.status(503).render("login", {
                title: "Login",
                error: "Cannot connect to HR Central Identity.",
                email
            });
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            return res.status(response.status === 401 ? 401 : 400).render("login", {
                title: "Login",
                error: data.message || data.error || "Invalid HR email or password.",
                email
            });
        }

        const token = data.token || data.accessToken;
        const hrUser = data.user;

        if (!token || !hrUser) {
            console.error("Unexpected HR login response:", data);

            return res.status(502).render("login", {
                title: "Login",
                error: "HR login response is missing user or token information.",
                email
            });
        }

        req.session.regenerate((sessionError) => {
            if (sessionError) return next(sessionError);

            req.session.hrToken = token;
            req.session.user = {
                id: hrUser.id,
                name: hrUser.name,
                email: hrUser.email || email,
                role: hrUser.role
            };

            req.session.save((saveError) => {
                if (saveError) return next(saveError);
                res.redirect("/");
            });
        });

    } catch (error) {
        next(error);
    }
};

export const logout = (req, res, next) => {
    req.session.destroy((error) => {
        if (error) return next(error);

        clearSessionCookie(res);
        res.redirect("/login");
    });
};
