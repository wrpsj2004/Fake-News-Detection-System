
import numpy as np
import pandas as pd
import joblib

from pathlib import Path
from scipy.sparse import load_npz

from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB

from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix
)

# ==========================================
# 1. PATHS
# ==========================================

DATA_DIR = Path("data/processed")
MODEL_DIR = Path("models")
REPORT_DIR = Path("reports")

MODEL_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)

# ==========================================
# 2. LOAD DATA
# ==========================================

print("=" * 60)
print("THAI FAKE NEWS - MODEL TRAINING")
print("=" * 60)

X_train = load_npz(DATA_DIR / "X_train_tfidf.npz")
X_test = load_npz(DATA_DIR / "X_test_tfidf.npz")

y_train = np.load(DATA_DIR / "y_train.npy")
y_test = np.load(DATA_DIR / "y_test.npy")

print("\nTraining Shape:", X_train.shape)
print("Testing Shape:", X_test.shape)

# Label mapping:
# 0 = ข่าวปลอม
# 1 = ข่าวจริง

target_names = ["ข่าวปลอม", "ข่าวจริง"]

# ==========================================
# 3. DEFINE MODELS
# ==========================================

models = {
    "Logistic Regression": LogisticRegression(
        max_iter=2000,
        random_state=42
    ),

    "Multinomial Naive Bayes": MultinomialNB(
        alpha=1.0
    )
}

results = []

# ==========================================
# 4. TRAIN AND EVALUATE
# ==========================================

for model_name, model in models.items():

    print("\n" + "=" * 60)
    print("MODEL:", model_name)
    print("=" * 60)

    # Train
    print("\nกำลังฝึกโมเดล...")
    model.fit(X_train, y_train)

    # Predict
    y_pred = model.predict(X_test)

    # Accuracy
    accuracy = accuracy_score(y_test, y_pred)

    print("\nAccuracy:", round(accuracy, 4))
    print("Accuracy (%):", round(accuracy * 100, 2), "%")

    # Classification Report
    print("\nClassification Report:")
    report = classification_report(
        y_test,
        y_pred,
        labels=[0, 1],
        target_names=target_names,
        digits=4,
        zero_division=0
    )

    print(report)

    # Confusion Matrix
    cm = confusion_matrix(
        y_test,
        y_pred,
        labels=[0, 1]
    )

    print("Confusion Matrix:")
    print(cm)

    # Save model
    model_filename = (
        "logistic_regression.joblib"
        if model_name == "Logistic Regression"
        else "naive_bayes.joblib"
    )

    joblib.dump(
        model,
        MODEL_DIR / model_filename
    )

    # Save confusion matrix
    cm_filename = (
        "confusion_logistic_regression.csv"
        if model_name == "Logistic Regression"
        else "confusion_naive_bayes.csv"
    )

    pd.DataFrame(
        cm,
        index=["Actual_Fake", "Actual_Real"],
        columns=["Predicted_Fake", "Predicted_Real"]
    ).to_csv(
        REPORT_DIR / cm_filename,
        encoding="utf-8-sig"
    )

    # Collect metrics
    report_dict = classification_report(
        y_test,
        y_pred,
        labels=[0, 1],
        target_names=target_names,
        output_dict=True,
        zero_division=0
    )

    results.append({
        "Model": model_name,
        "Accuracy": accuracy,
        "Precision_Macro": report_dict["macro avg"]["precision"],
        "Recall_Macro": report_dict["macro avg"]["recall"],
        "F1_Macro": report_dict["macro avg"]["f1-score"],
        "F1_Weighted": report_dict["weighted avg"]["f1-score"]
    })

    print("\nบันทึกโมเดล:", MODEL_DIR / model_filename)

# ==========================================
# 5. COMPARE MODELS
# ==========================================

results_df = pd.DataFrame(results)

results_df = results_df.sort_values(
    by="F1_Macro",
    ascending=False
)

print("\n" + "=" * 60)
print("MODEL COMPARISON")
print("=" * 60)

print(
    results_df.to_string(
        index=False,
        float_format=lambda x: f"{x:.4f}"
    )
)

# Save comparison report
results_df.to_csv(
    REPORT_DIR / "model_comparison.csv",
    index=False,
    encoding="utf-8-sig"
)

print("\nบันทึกผลเปรียบเทียบ:",
      REPORT_DIR / "model_comparison.csv")

print("\nMODEL TRAINING COMPLETED")
