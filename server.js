
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const app = express();
const PORT = process.env.PORT || 3000;

// Folders and files
const DATA_FILE = path.join(__dirname, "students.json");
const UPLOAD_DIR = path.join(__dirname, "uploads");

// Create uploads folder automatically if it does not exist
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Middleware
app.use(cors());
app.use(express.json());

// Make uploaded photos accessible through a URL
app.use("/uploads", express.static(UPLOAD_DIR));

// Configure photo storage
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, UPLOAD_DIR);
    },

    filename: function (req, file, cb) {
        const extension = path.extname(file.originalname).toLowerCase();
        const safeName = Date.now() + "-" + Math.round(Math.random() * 1E9);

        cb(null, safeName + extension);
    }
});

// Accept image files only, with a 5 MB limit
const upload = multer({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024
    },
    fileFilter: function (req, file, cb) {
        if (file.mimetype.startsWith("image/")) {
            cb(null, true);
        } else {
            cb(new Error("Only image files are allowed"));
        }
    }
});

// Read student records
function readStudents() {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            return [];
        }

        return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    } catch (error) {
        console.error("Error reading students:", error);
        return [];
    }
}

// Save student records
function saveStudents(students) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(students, null, 2));
}

// Test server connection
app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "Student Registration Server is running"
    });
});

// Retrieve all students
app.get("/api/students", (req, res) => {
    const students = readStudents();

    const studentsWithPhotoUrls = students.map(student => ({
        ...student,
        photoUrl: student.photoPath
            ? `${req.protocol}://${req.get("host")}${student.photoPath}`
            : null
    }));

    res.json({
        success: true,
        students: studentsWithPhotoUrls
    });
});

// Register student and optionally receive a photo
app.post("/api/students", upload.single("photo"), (req, res) => {
    const {
        studentName,
        registrationNumber,
        email,
        gender,
        school,
        department,
        programme,
        studyMode
    } = req.body;

    if (!studentName || !registrationNumber || !email) {
        // Remove uploaded photo if required details are missing
        if (req.file) {
            fs.unlinkSync(req.file.path);
        }

        return res.status(400).json({
            success: false,
            message: "Name, registration number and email are required"
        });
    }

    const students = readStudents();

    const existingStudent = students.find(
        student => student.registrationNumber === registrationNumber
    );

    if (existingStudent) {
        if (req.file) {
            fs.unlinkSync(req.file.path);
        }

        return res.status(409).json({
            success: false,
            message: "Registration number already exists"
        });
    }

    const newStudent = {
        id: Date.now(),
        studentName,
        registrationNumber,
        email,
        gender,
        school,
        department,
        programme,
        studyMode,
        photoPath: req.file ? `/uploads/${req.file.filename}` : null
    };

    students.push(newStudent);
    saveStudents(students);

    res.status(201).json({
        success: true,
        message: "Student registered successfully",
        student: {
            ...newStudent,
            photoUrl: newStudent.photoPath
                ? `${req.protocol}://${req.get("host")}${newStudent.photoPath}`
                : null
        }
    });
});

// Handle upload and other request errors
app.use((err, req, res, next) => {
    console.error("Request error:", err.message);

    if (err instanceof multer.MulterError) {
        return res.status(400).json({
            success: false,
            message: err.code === "LIMIT_FILE_SIZE"
                ? "Photo must not exceed 5 MB"
                : err.message
        });
    }

    res.status(400).json({
        success: false,
        message: err.message || "Something went wrong"
    });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});
