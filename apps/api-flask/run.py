#!/usr/bin/env python3
"""
Script to run the Flask Login API
"""

import os
import subprocess
import sys

def install_requirements():
    """Install required packages"""
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", "requirements.txt"])
        print("Dependencies installed successfully!")
        return True
    except subprocess.CalledProcessError:
        print("Failed to install dependencies")
        return False

def run_app():
    """Run the Flask application"""
    try:
        os.system("python app.py")
    except Exception as e:
        print(f"Error running application: {e}")

if __name__ == "__main__":
    print("Setting up Flask Login API...")
    
    # Install requirements
    if install_requirements():
        print("Starting Flask application...")
        run_app()
    else:
        print("Failed to setup the application")