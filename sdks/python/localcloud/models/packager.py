"""
Model Packager
Packages model files into .lcbmodel format with metadata and signatures.
"""

import os
import json
import zipfile
import hashlib
import tempfile
import shutil
from pathlib import Path
from typing import Dict, List, Optional, Any
from datetime import datetime
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.primitives.serialization import (
    load_pem_private_key,
    load_pem_public_key,
    Encoding,
    PrivateFormat,
    PublicFormat,
    NoEncryption
)
from cryptography.hazmat.backends import default_backend


class ModelPackager:
    """
    Package model files into .lcbmodel format.
    
    .lcbmodel is a ZIP archive containing:
    - model.json: Model metadata
    - signature.sig: RSA signature of metadata + file checksums
    - model files: Actual model files (weights, configs, etc.)
    """
    
    def __init__(self):
        self.backend = default_backend()
    
    def package(
        self,
        model_dir: str,
        output_path: str,
        private_key_path: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
        marketplace: Optional[Dict[str, Any]] = None
    ) -> str:
        """
        Package a model directory into .lcbmodel format.
        
        Args:
            model_dir: Directory containing model files
            output_path: Output .lcbmodel file path
            private_key_path: Optional path to private key for signing
            metadata: Optional additional metadata to include
            
        Returns:
            Path to created .lcbmodel file
            
        Raises:
            ValueError: If model directory is invalid
            IOError: If files cannot be read/written
        """
        model_path = Path(model_dir)
        if not model_path.exists() or not model_path.is_dir():
            raise ValueError(f"Model directory does not exist: {model_dir}")
        
        # Validate model directory structure
        self._validate_model_directory(model_path)
        
        # Collect all model files
        model_files = self._collect_model_files(model_path)
        
        # Calculate checksums
        checksums = self._calculate_checksums(model_path, model_files)
        
        # Create model metadata
        model_metadata = self._create_metadata(
            model_path,
            model_files,
            checksums,
            metadata,
            marketplace
        )
        
        # Sign metadata if private key provided
        signature_data = None
        if private_key_path:
            signature_data = self._sign_metadata(
                model_metadata,
                checksums,
                private_key_path
            )
        
        # Create .lcbmodel package
        self._create_package(
            model_path,
            model_files,
            model_metadata,
            signature_data,
            output_path
        )
        
        return output_path
    
    def _validate_model_directory(self, model_path: Path) -> None:
        """Validate model directory structure."""
        # Check for common model files
        common_extensions = ['.pkl', '.h5', '.pt', '.pth', '.onnx', '.pb', '.tflite', '.json', '.yaml', '.yml']
        has_model_files = False
        
        for file_path in model_path.rglob('*'):
            if file_path.is_file():
                if any(file_path.suffix.lower() in ext for ext in common_extensions):
                    has_model_files = True
                    break
        
        if not has_model_files:
            raise ValueError(
                "Model directory does not contain recognized model files. "
                "Expected files with extensions: .pkl, .h5, .pt, .pth, .onnx, .pb, .tflite, .json, .yaml, .yml"
            )
    
    def _collect_model_files(self, model_path: Path) -> List[Path]:
        """Collect all model files from directory."""
        model_files = []
        
        for file_path in model_path.rglob('*'):
            if file_path.is_file():
                # Skip hidden files and common non-model files
                if not file_path.name.startswith('.') and file_path.name not in ['__pycache__', '.git']:
                    model_files.append(file_path)
        
        if not model_files:
            raise ValueError("No model files found in directory")
        
        return sorted(model_files)
    
    def _calculate_checksums(self, model_path: Path, model_files: List[Path]) -> Dict[str, str]:
        """Calculate SHA256 checksums for all model files."""
        checksums = {}
        
        for file_path in model_files:
            relative_path = file_path.relative_to(model_path)
            file_hash = hashlib.sha256()
            
            with open(file_path, 'rb') as f:
                while chunk := f.read(8192):
                    file_hash.update(chunk)
            
            checksums[str(relative_path)] = file_hash.hexdigest()
        
        return checksums
    
    def _create_metadata(
        self,
        model_path: Path,
        model_files: List[Path],
        checksums: Dict[str, str],
        additional_metadata: Optional[Dict[str, Any]] = None,
        marketplace: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Create model metadata."""
        # Get model directory name as default ID
        model_id = model_path.name
        
        # Try to find model config file
        config_file = None
        for ext in ['.json', '.yaml', '.yml']:
            config_path = model_path / f'model{ext}'
            if config_path.exists():
                config_file = str(config_path.relative_to(model_path))
                break
        
        metadata = {
            'format': 'lcbmodel',
            'version': '1.0.0',
            'id': additional_metadata.get('id', model_id) if additional_metadata else model_id,
            'name': additional_metadata.get('name', model_id) if additional_metadata else model_id,
            'description': additional_metadata.get('description', '') if additional_metadata else '',
            'version': additional_metadata.get('version', '1.0.0') if additional_metadata else '1.0.0',
            'framework': additional_metadata.get('framework', 'unknown') if additional_metadata else 'unknown',
            'created': datetime.utcnow().isoformat() + 'Z',
            'files': [str(f.relative_to(model_path)) for f in model_files],
            'checksums': checksums,
            'config_file': config_file,
            'total_size': sum(f.stat().st_size for f in model_files)
        }
        
        # Add marketplace metadata if provided
        if marketplace:
            metadata['marketplace'] = {
                'requiresLicense': marketplace.get('requiresLicense', False),
                'licenseType': marketplace.get('licenseType', 'free'),
                'publisher': marketplace.get('publisher', ''),
                'category': marketplace.get('category', ''),
                'tags': marketplace.get('tags', []),
                'pricing': marketplace.get('pricing', {}),
                'version': marketplace.get('version', '1.0.0')
            }
        
        # Add any additional metadata
        if additional_metadata:
            for key, value in additional_metadata.items():
                if key not in ['id', 'name', 'description', 'version', 'framework']:
                    metadata[f'_{key}'] = value
        
        return metadata
    
    def _sign_metadata(
        self,
        metadata: Dict[str, Any],
        checksums: Dict[str, str],
        private_key_path: str
    ) -> Dict[str, Any]:
        """Sign model metadata with private key."""
        if not os.path.exists(private_key_path):
            raise ValueError(f"Private key file not found: {private_key_path}")
        
        # Create signature payload
        payload = {
            'metadata': metadata,
            'checksums': checksums,
            'timestamp': datetime.utcnow().isoformat() + 'Z'
        }
        
        payload_json = json.dumps(payload, sort_keys=True, separators=(',', ':'))
        payload_bytes = payload_json.encode('utf-8')
        
        # Load private key
        with open(private_key_path, 'rb') as f:
            private_key_data = f.read()
        
        try:
            private_key = load_pem_private_key(
                private_key_data,
                password=None,
                backend=self.backend
            )
        except Exception as e:
            raise ValueError(f"Failed to load private key: {e}")
        
        # Sign payload
        signature = private_key.sign(
            payload_bytes,
            padding.PKCS1v15(),
            hashes.SHA256()
        )
        
        # Calculate payload hash
        payload_hash = hashlib.sha256(payload_bytes).hexdigest()
        
        return {
            'algorithm': 'RSA-SHA256',
            'signature': signature.hex(),
            'timestamp': payload['timestamp'],
            'payload_hash': payload_hash
        }
    
    def _create_package(
        self,
        model_path: Path,
        model_files: List[Path],
        metadata: Dict[str, Any],
        signature_data: Optional[Dict[str, Any]],
        output_path: str
    ) -> None:
        """Create .lcbmodel ZIP package."""
        output_file = Path(output_path)
        output_file.parent.mkdir(parents=True, exist_ok=True)
        
        with zipfile.ZipFile(output_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
            # Add model.json
            zipf.writestr(
                'model.json',
                json.dumps(metadata, indent=2, sort_keys=True)
            )
            
            # Add signature if available
            if signature_data:
                zipf.writestr(
                    'signature.sig',
                    json.dumps(signature_data, indent=2, sort_keys=True)
                )
            
            # Add all model files
            for file_path in model_files:
                relative_path = file_path.relative_to(model_path)
                zipf.write(file_path, relative_path)


class ModelInspector:
    """Inspect .lcbmodel packages."""
    
    def __init__(self):
        self.backend = default_backend()
    
    def inspect(self, model_path: str, public_key_path: Optional[str] = None) -> Dict[str, Any]:
        """
        Inspect a .lcbmodel package.
        
        Args:
            model_path: Path to .lcbmodel file
            public_key_path: Optional path to public key for signature verification
            
        Returns:
            Dictionary containing model information
            
        Raises:
            ValueError: If model file is invalid
            IOError: If file cannot be read
        """
        if not os.path.exists(model_path):
            raise ValueError(f"Model file not found: {model_path}")
        
        if not model_path.endswith('.lcbmodel'):
            raise ValueError(f"File must have .lcbmodel extension: {model_path}")
        
        # Extract and read metadata
        with zipfile.ZipFile(model_path, 'r') as zipf:
            # Read model.json
            if 'model.json' not in zipf.namelist():
                raise ValueError("model.json not found in package")
            
            metadata = json.loads(zipf.read('model.json').decode('utf-8'))
            
            # Read signature if available
            signature_data = None
            if 'signature.sig' in zipf.namelist():
                signature_data = json.loads(zipf.read('signature.sig').decode('utf-8'))
            
            # Verify file checksums
            checksum_errors = []
            for file_path, expected_hash in metadata.get('checksums', {}).items():
                if file_path in zipf.namelist():
                    file_data = zipf.read(file_path)
                    actual_hash = hashlib.sha256(file_data).hexdigest()
                    if actual_hash != expected_hash:
                        checksum_errors.append(f"{file_path}: checksum mismatch")
            
            # Verify signature if public key provided
            signature_valid = None
            if signature_data and public_key_path:
                signature_valid = self._verify_signature(
                    metadata,
                    signature_data,
                    public_key_path
                )
        
        result = {
            'path': model_path,
            'metadata': metadata,
            'signature': signature_data is not None,
            'signature_valid': signature_valid,
            'checksum_errors': checksum_errors,
            'valid': len(checksum_errors) == 0 and (signature_valid is None or signature_valid)
        }
        
        return result
    
    def _verify_signature(
        self,
        metadata: Dict[str, Any],
        signature_data: Dict[str, Any],
        public_key_path: str
    ) -> bool:
        """Verify model signature."""
        if not os.path.exists(public_key_path):
            raise ValueError(f"Public key file not found: {public_key_path}")
        
        # Reconstruct payload
        payload = {
            'metadata': metadata,
            'checksums': metadata.get('checksums', {}),
            'timestamp': signature_data.get('timestamp')
        }
        
        payload_json = json.dumps(payload, sort_keys=True, separators=(',', ':'))
        payload_bytes = payload_json.encode('utf-8')
        
        # Load public key
        with open(public_key_path, 'rb') as f:
            public_key_data = f.read()
        
        try:
            public_key = load_pem_public_key(
                public_key_data,
                backend=self.backend
            )
        except Exception as e:
            raise ValueError(f"Failed to load public key: {e}")
        
        # Verify signature
        try:
            signature_bytes = bytes.fromhex(signature_data['signature'])
            public_key.verify(
                signature_bytes,
                payload_bytes,
                padding.PKCS1v15(),
                hashes.SHA256()
            )
            return True
        except Exception:
            return False

