#!/usr/bin/env python3
"""
Generate Third-Party License Matrix
Scans dependencies and generates license CSV
"""
import subprocess
import json
import csv
import sys
from pathlib import Path

def scan_npm_licenses(repo_root):
    """Scan npm/pnpm dependencies"""
    licenses = []
    
    # Check package.json files
    for pkg_file in Path(repo_root).rglob('package.json'):
        if 'node_modules' in str(pkg_file):
            continue
        
        try:
            with open(pkg_file) as f:
                pkg_data = json.load(f)
                
            deps = {}
            deps.update(pkg_data.get('dependencies', {}))
            deps.update(pkg_data.get('devDependencies', {}))
            
            for dep, version in deps.items():
                licenses.append({
                    'package': dep,
                    'version': version,
                    'type': 'npm',
                    'license': 'Unknown',  # Would need to fetch from npm registry
                    'source': str(pkg_file.relative_to(repo_root))
                })
        except:
            pass
    
    return licenses

def scan_python_licenses(repo_root):
    """Scan Python dependencies"""
    licenses = []
    
    # Check requirements.txt
    for req_file in Path(repo_root).rglob('requirements.txt'):
        try:
            with open(req_file) as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#'):
                        parts = line.split('==')
                        pkg = parts[0].strip()
                        version = parts[1].strip() if len(parts) > 1 else 'unknown'
                        licenses.append({
                            'package': pkg,
                            'version': version,
                            'type': 'python',
                            'license': 'Unknown',
                            'source': str(req_file.relative_to(repo_root))
                        })
        except:
            pass
    
    # Check setup.py
    for setup_file in Path(repo_root).rglob('setup.py'):
        try:
            with open(setup_file) as f:
                content = f.read()
                # Simple extraction (would need proper parsing)
                if 'install_requires' in content:
                    licenses.append({
                        'package': 'setup.py dependencies',
                        'version': 'unknown',
                        'type': 'python',
                        'license': 'See setup.py',
                        'source': str(setup_file.relative_to(repo_root))
                    })
        except:
            pass
    
    return licenses

def generate_csv(licenses, output_path):
    """Generate CSV file"""
    with open(output_path, 'w', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['Package', 'Version', 'Type', 'License', 'Source'])
        
        for lic in licenses:
            writer.writerow([
                lic['package'],
                lic['version'],
                lic['type'],
                lic['license'],
                lic['source']
            ])

def main():
    repo_root = sys.argv[1] if len(sys.argv) > 1 else '.'
    output_path = 'legal/third_party_licenses.csv'
    
    print(f"📋 Scanning dependencies in {repo_root}...")
    
    licenses = []
    licenses.extend(scan_npm_licenses(repo_root))
    licenses.extend(scan_python_licenses(repo_root))
    
    # Remove duplicates
    seen = set()
    unique_licenses = []
    for lic in licenses:
        key = (lic['package'], lic['version'], lic['type'])
        if key not in seen:
            seen.add(key)
            unique_licenses.append(lic)
    
    generate_csv(unique_licenses, output_path)
    
    print(f"✅ License matrix generated: {output_path}")
    print(f"   Found {len(unique_licenses)} dependencies")

if __name__ == '__main__':
    main()

