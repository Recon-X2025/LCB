from setuptools import setup

setup(
    name="localcloud-plugin-example-python",
    version="1.0.0",
    description="Example Python plugin for Local Cloud in a Box",
    py_modules=["plugin"],
    entry_points={
        'localcloud.plugin': [
            'example-python = plugin:Plugin'
        ]
    },
    install_requires=[],
)

