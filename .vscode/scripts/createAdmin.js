import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import bcrypt from "bcryptjs";
import { sequelize, User } from "../models/index.js";

const rl = readline.createInterface({
    input: stdin,
    output: stdout
});

try {
    await sequelize.authenticate();

    console.log("\n=== APEXSTAY LOCAL ADMIN SETUP ===\n");

    const username = (await rl.question("Enter admin username: ")).trim();
    const password = await rl.question("Enter admin password (minimum 8 characters): ");
    const confirmPassword = await rl.question("Confirm admin password: ");

    if (!username || username.length > 80) {
        throw new Error("Username is required and must not exceed 80 characters.");
    }

    if (password.length < 8) {
        throw new Error("Password must contain at least 8 characters.");
    }

    if (password !== confirmPassword) {
        throw new Error("Passwords do not match.");
    }

    const existingUser = await User.findOne({
        where: { username }
    });

    if (existingUser) {
        throw new Error("This username already exists.");
    }

    const password_hash = await bcrypt.hash(password, 12);

    await User.create({
        username,
        password_hash,
        role: "Administrator"
    });

    console.log("\nSUCCESS! Local administrator account created.");
    console.log("Username:", username);
    console.log("Role: Administrator");

} catch (error) {
    console.error("\nADMIN SETUP FAILED:", error.message);
    process.exitCode = 1;
} finally {
    rl.close();
    await sequelize.close();
}