# 🌌 DSA Universe 3D

An interactive, immersive **3D Data Structure Visualizer** built with **Three.js** — explore Stacks, Queues, Binary Search Trees, and Sorting Algorithms in a stunning 3D environment.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)

---

## ✨ Features

### 📚 Data Structures
- **Stack** — Push, Pop, Peek, Clear, and Batch Push with animated 3D blocks inside a transparent cylinder
- **Queue** — Enqueue, Dequeue, and Peek with 3D spheres on a conveyor belt
- **Binary Search Tree (BST)** — Insert, Search, Delete, and Traversals (Inorder, Preorder, Postorder) with animated 3D nodes and edges
- **Sorting Algorithms** — Bubble Sort and Selection Sort with real-time animated bar visualizations

### 🎮 Interactive Experience
- 🔊 Built-in **Sound Engine** with synth-generated audio feedback for every operation
- 🎥 **Orbit Controls** — Rotate, zoom, and pan the 3D scene freely
- ✨ **Particle Effects** — Burst animations on push/pop/enqueue/dequeue
- 📊 **Live Statistics** — Operation counters, comparisons, swaps, and stack fill status
- 🎯 **Demos** — Reverse String and Sort Stack demonstrations

### 🔐 Auth System
- Login / Register with local mock database
- Guest mode for quick access
- Session management with user profiles

### 🎨 Design
- Dark-themed, futuristic UI with glassmorphism effects
- Responsive layout with sidebar controls
- Smooth GSAP-powered animations
- Loading screen with spinner

---

## 🚀 Getting Started

### Prerequisites
- A modern web browser (Chrome, Firefox, Edge, Brave, etc.)

### Run Locally

1. **Clone the repository**
   ```bash
   git clone https://github.com/Kirtiman156/DSA-Universe-3D.git
   cd DSA-Universe-3D
   ```

2. **Open `index.html`** in your browser  
   Or use a local server:
   ```bash
   # Using Python
   python -m http.server 8000

   # Using Node.js (npx)
   npx serve .
   ```

3. **Explore!** — Login or enter as Guest, select a data structure mode, and start visualizing.

---

## 🛠️ Tech Stack

| Technology | Purpose |
|------------|---------|
| **HTML5** | Structure & layout |
| **CSS3** | Styling, glassmorphism, animations |
| **JavaScript** | Application logic & interactivity |
| **Three.js** | 3D rendering & scene management |
| **GSAP** | Smooth animations & transitions |
| **OrbitControls** | 3D camera navigation |

---

## 📁 Project Structure

```
DSA-Universe-3D/
├── index.html                    # Main application page
├── styles.css                    # All styles & themes
├── script.js                     # Core logic (auth, 3D scene, data structures, sorting)
├── enhanced-ds-visualizer.html   # Enhanced visualizer variant
├── lib/
│   └── three.min.js              # Three.js library (local copy)
└── README.md                     # This file
```

---

## 📸 Modes Overview

| Mode | Description |
|------|-------------|
| 🥞 **Stack** | LIFO structure with animated 3D blocks, capacity slider, and demos |
| 🚂 **Queue** | FIFO structure with 3D spheres on a conveyor belt |
| 🌳 **BST** | Binary Search Tree with insertion, deletion, search & traversals |
| 📊 **Sorting** | Visual sorting with Bubble Sort & Selection Sort algorithms |

---

## 👥 Authors

- **Kirtiman Singh** — [GitHub](https://github.com/Kirtiman156)
- **Rohit Kumar Sah**

---

## 📄 License

This project is open source and available for educational purposes.

---

<p align="center">
  Made with ❤️ by Kirtiman Singh & Rohit Kumar Sah
</p>
