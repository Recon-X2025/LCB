from setuptools import setup, find_packages

setup(
    name="localcloud-sdk-python",
    version="1.0.0",
    description="Python SDK for Local Cloud in a Box",
    author="",
    author_email="",
    url="",
    packages=find_packages(),
    install_requires=[
        "requests>=2.31.0",
        "cryptography>=3.4.8",
    ],
    python_requires=">=3.8",
    classifiers=[
        "Development Status :: 4 - Beta",
        "Intended Audience :: Developers",
        "License :: OSI Approved :: MIT License",
        "Programming Language :: Python :: 3",
        "Programming Language :: Python :: 3.8",
        "Programming Language :: Python :: 3.9",
        "Programming Language :: Python :: 3.10",
        "Programming Language :: Python :: 3.11",
    ],
)

