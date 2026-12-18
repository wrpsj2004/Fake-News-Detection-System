"""Deploy to a Hugging Face Docker Space (free CPU tier, 16 GB RAM).

    hf auth login                      # once, with a token that has write access
    python deploy_hf.py <user>/<space>

Creates the Space if needed and uploads only what the Dockerfile needs
(same list as .dockerignore), in one commit. Re-run to redeploy.
"""
import sys

from huggingface_hub import HfApi

# Space config: Hugging Face reads it from the Space's README.md front matter.
SPACE_README = """---
title: Thai Fake News Detection
emoji: 📰
colorFrom: gray
colorTo: red
sdk: docker
app_port: 8000
pinned: false
---

Thai news headline classifier (WangchanBERTa). Source and docs are in the project's GitHub repository.
"""

ALLOW = [
    "Dockerfile",
    "api.py",
    "predictor.py",
    "evidence.py",
    "database.py",
    "requirements-api.txt",
    "models/wangchanberta_v2/*",
    "data/processed/afnc_new.csv",
    "data/external/afnc/afnc_posts.csv",
    "frontend/**",
]
IGNORE = ["frontend/node_modules/**", "frontend/dist/**", "**/__pycache__/**"]


def main() -> None:
    if len(sys.argv) != 2 or "/" not in sys.argv[1]:
        sys.exit("usage: python deploy_hf.py <user>/<space>")
    repo_id = sys.argv[1]
    api = HfApi()
    api.create_repo(repo_id, repo_type="space", space_sdk="docker", exist_ok=True)
    api.upload_file(
        path_or_fileobj=SPACE_README.encode("utf-8"),
        path_in_repo="README.md",
        repo_id=repo_id,
        repo_type="space",
    )
    api.upload_folder(
        folder_path=".",
        repo_id=repo_id,
        repo_type="space",
        allow_patterns=ALLOW,
        ignore_patterns=IGNORE,
        commit_message="Deploy",
    )
    print(f"Uploaded. Build log: https://huggingface.co/spaces/{repo_id}")


if __name__ == "__main__":
    main()
