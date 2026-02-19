# Petri Net-Based Maintainability Assessment for Low-Code Workflows

**Author:** Gerk-Jan Huisma \
**Institution:** University of Amsterdam (Master Software Engineering) \
**Host Organization:** Xillio

This repository contains the complete source code, analysis pipeline, and artifact generation scripts for the Master's thesis: _"Petri Net-Based Maintainability Assessment for Low-Code Workflows."_

## 📖 Overview

The widespread use of Low-Code Development Platforms (LCDPs) has created a need for formal methods to assess the maintainability of the software they produce. This study addresses this by:

1. **Transforming** proprietary Xill4 low-code workflows into formal Petri net models.
2. **Analyzing** these models using a suite of structural and behavioral metrics.
3. **Validating** the metrics against expert judgment to derive a composite maintainability score.

## 📂 Repository Structure

The project is organized as a monorepo with two main packages:

1.  **`packages/petri-nets/` (TypeScript)**:
    - Contains the core logic for parsing Xill4 workflows and generating Petri nets.
    - Implements the graph transformation rules and the metric calculation strategies.
    - Includes the **PIPE GUI** and a compatible JRE for visualizing the generated nets.

2.  **`packages/results/` (Python/Jupyter)**:
    - Contains the statistical analysis pipeline.
    - Processes the raw metric data to generate correlations, regression models, and visualizations found in the thesis.
    - Handles the validation against expert responses (`validation.csv`).

## 🚀 Prerequisites

To reproduce the results or run the code, you will need:

- **Node.js** (v18+ recommended) and **npm**
- **Python** (3.9+ recommended)

**Note on Java:** A compatible Java Runtime Environment (`jdk8u452-b09-jre`) is included in the `packages/petri-nets` folder to ensure the PIPE GUI runs correctly without requiring a system-wide Java 8 installation.

## 🛠️ Part 1: Transformation & Metrics (`packages/petri-nets`)

This package handles the transformation of visual workflows into Petri nets and the calculation of raw metrics.

### Installation

Navigate to the package directory and install dependencies:

```bash
cd packages/petri-nets
npm install
```

### Key Components

- **Transformation Logic:**
    - `src/lib/PetriNetBuilder.ts`: Implements the graph-to-net construction and mapping rules.
    - `src/lib/schemas.ts`: Defines the types and schemas for the internal representation.

- **I/O & Serialization:**
    - `src/lib/PipeXMLBuilder.ts`: Handles the export of internal models to PIPE-compatible XML.

- **Metric Strategies:**
    - `src/lib/analysis/strategies/`: Contains the implementation of all structural and behavioral metrics (e.g., _Volume_, _Cyclomatic Number_, _Liveness_).
    - `src/lib/analysis/Analyser.ts`: The orchestrator that runs selected strategies against a workflow.

### Usage Scripts

The `package.json` defines several scripts for reproducibility. **Note:** The `output/nets/` and `output/analysis/` directories are already pre-populated in this repository. You only need to run these scripts if you modify the codebase or add new Xill4 workflows.

1. **Parse Workflows (Required first step):**
   Reads the synthetic JSON workflows from `flows/` and transforms them into structural Petri net JSON files.

    ```bash
    npm run parse
    ```

2. **Run Metric Analysis:**
   Computes the structural and behavioral metrics for the generated Petri nets (incorporating the timeout logic described in the thesis).

    ```bash
    npm run analyse
    ```

    _This runs `src/scripts/analyse.ts` and outputs the raw runtime and metric data to `output/analysis/` for the Python pipeline._

3. **Generate State-Space / Coverability Graph:**
   Attempts to generate the full state-space graph for the nets (demonstrating the state-space explosion and timeouts discussed in the thesis).

    ```bash
    npm run coverability
    ```

4. **Generate Petri Net XMLs:**
   Transforms the generated Petri nets into `.xml` files for visual inspection.

    ```bash
    npm run xml
    ```

    _Output location:_ `output/pipe/`

5. **Visualize with PIPE:**
   Launch the included Platform Independent Petri Net Editor (PIPE) using the bundled JRE:
    ```bash
    npm start
    ```
    _Once open, you can load the XML files generated in the `output/pipe/` folder._

> **Note on Data:** The proprietary source workflows (JSON) analyzed in the thesis are **not** included in this repository due to confidentiality. However, the repository contains synthetic examples in `flows/` and the logic is fully functional for any compliant Xill4 export.

## 📊 Part 2: Statistical Analysis (`packages/results`)

This package processes the metric data, performs the cost-benefit analysis, and validates the model against expert judgment.

### Installation

Navigate to the results directory. This package includes shell scripts mapped to NPM commands to safely set up a Python virtual environment (`venv`) and install dependencies:

```bash
cd packages/results
npm run install
```

_(This triggers `init.sh` which creates the `venv` and installs `requirements.txt`)._

### The Analysis Pipeline (`analyse.ipynb`)

The core of the empirical evaluation is contained entirely within the Jupyter notebook **`analyse.ipynb`**. This notebook reproduces the following sections of the thesis:

1. **Computational Cost Analysis:**
    - Ingests per-workflow results and durations.
    - Fits theory-guided models (linear vs. exponential).
    - Computes 95% Confidence Intervals (CI) for trends.

2. **Metric Selection & Correlation:**
    - Builds the Pearson correlation matrix.
    - Applies **Grouping A** (thresholding `|r| > 0.70`) and **Grouping B** (Fisher's CI `> 0.50`).
    - Selects the final composite metrics (_Volume_ and _Average Output Arcs per Transition_).

3. **Expert Validation:**
    - Loads anonymized expert responses from **`validation.csv`**.
    - Calculates Inter-Rater Agreement.
    - Compares the model-generated ranking against the expert consensus.
    - Computes the Spearman correlation (`ρ`) and statistical significance (`p`-value).

### Reproducibility Note regarding Randomness

While the analysis involves permutation tests and sampling, all random seeds are **fixed to `42`** within the notebook. This ensures that the "random" components of the analysis (such as the stratification and sampling of workflow ordering) are deterministic and exactly reproducible.

### Running the Analysis

Because the metric calculations from Part 1 are already committed to the repository, you can run this analysis immediately:

1. Start the Jupyter Lab server via the NPM wrapper (this activates the virtual environment automatically):
    ```bash
    npm start
    ```
2. Open `analyse.ipynb` in your browser and execute all cells to reproduce the figures, tables, and correlation data found in the thesis.

## 📝 License & Citation

This code was developed for the Master Software Engineering thesis at the University of Amsterdam.

If you use this work, please cite the thesis:

> Huisma, G. (2026). _Petri Net-Based Maintainability Assessment for Low-Code Workflows_ (Master's thesis). University of Amsterdam.

**Contact:**

- Gerk-Jan Huisma: [gerk-jan.huisma@student.uva.nl](mailto:gerk-jan.huisma@student.uva.nl)
- Project Link: [https://github.com/ghuisma/xill4-thesis](https://github.com/ghuisma/xill4-thesis)
