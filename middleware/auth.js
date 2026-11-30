
import jwt from "jsonwebtoken";

const COOKIE_NAME = "apexstay_m3.sid";

export function clearSessionCookie(res) {
    res.clearCookie(COOKIE_NAME, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/"
    });
}

export function requireHRAuth(req, res, next) {
    const token = req.session?.hrToken;

    if (!token) {
        if (req.originalUrl.startsWith("/api/")) {
            return res.status(401).json({
                error: "Please log in to continue."
            });
        }

        return res.redirect("/login");
    }

    try {
        const decoded = jwt.verify(token, process.env.AUTH_TOKEN_SECRET, {
            algorithms: ["HS256"],
            issuer: process.env.AUTH_TOKEN_ISSUER || "apexstay-hr",
            audience: process.env.AUTH_TOKEN_AUDIENCE || "apexstay-erp"
        });

        req.user = {
            id: decoded.id || decoded.sub,
            name: decoded.name,
            email: decoded.email,
            role: decoded.role
        };

        res.locals.currentUser = req.user;

        next();
    } catch (error) {
        console.error("HR token verification failed:", error.message);

        req.session.destroy(() => {
            clearSessionCookie(res);

            if (req.originalUrl.startsWith("/api/")) {
                return res.status(401).json({
                    error: "Your session has expired. Please log in again."
                });
            }

            res.redirect("/login");
        });
    }
}

export function redirectIfAuthenticated(req, res, next) {
    if (req.session?.hrToken) {
        return res.redirect("/");
    }

    next();
}
