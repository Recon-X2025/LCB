"""
Model License Management
Offline license key generation and validation for .lcbmodel packages
"""

import os
import json
import hashlib
import hmac
import base64
from datetime import datetime, timedelta
from typing import Dict, Optional, Any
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


class ModelLicense:
    """
    Model license management for offline activation.
    """
    
    def __init__(self):
        self.backend = default_backend()
    
    def generate_license_key(
        self,
        model_id: str,
        tenant: str = 'default',
        expires_at: Optional[datetime] = None,
        max_activations: int = 1,
        private_key_path: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None
    ) -> str:
        """
        Generate an offline license key for a model.
        
        Args:
            model_id: Model identifier
            tenant: Tenant identifier
            expires_at: Expiration date (None for no expiration)
            max_activations: Maximum number of activations
            private_key_path: Path to private key for signing
            metadata: Additional metadata
            
        Returns:
            Base64-encoded license key
        """
        # Create license payload
        payload = {
            'modelId': model_id,
            'tenant': tenant,
            'issuedAt': datetime.utcnow().isoformat(),
            'expiresAt': expires_at.isoformat() if expires_at else None,
            'maxActivations': max_activations,
            'metadata': metadata or {}
        }
        
        # Serialize payload
        payload_json = json.dumps(payload, sort_keys=True)
        payload_bytes = payload_json.encode('utf-8')
        
        # Sign payload if private key provided
        if private_key_path and os.path.exists(private_key_path):
            with open(private_key_path, 'rb') as f:
                private_key_data = f.read()
            
            private_key = load_pem_private_key(
                private_key_data,
                password=None,
                backend=self.backend
            )
            
            # Sign payload
            signature = private_key.sign(
                payload_bytes,
                padding.PSS(
                    mgf=padding.MGF1(hashes.SHA256()),
                    salt_length=padding.PSS.MAX_LENGTH
                ),
                hashes.SHA256()
            )
            
            # Encode license key
            license_data = {
                'payload': payload_json,
                'signature': base64.b64encode(signature).decode('utf-8')
            }
            
            license_json = json.dumps(license_data)
            license_key = base64.b64encode(license_json.encode('utf-8')).decode('utf-8')
        else:
            # Simple HMAC-based license (for testing)
            secret = os.getenv('MODEL_LICENSE_SECRET', 'default-secret-key')
            hmac_signature = hmac.new(
                secret.encode('utf-8'),
                payload_bytes,
                hashlib.sha256
            ).hexdigest()
            
            license_data = {
                'payload': payload_json,
                'signature': hmac_signature
            }
            
            license_json = json.dumps(license_data)
            license_key = base64.b64encode(license_json.encode('utf-8')).decode('utf-8')
        
        return license_key
    
    def validate_license_key(
        self,
        license_key: str,
        model_id: str,
        public_key_path: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Validate a license key.
        
        Args:
            license_key: Base64-encoded license key
            model_id: Expected model ID
            public_key_path: Path to public key for verification
            
        Returns:
            Validation result with payload and status
        """
        try:
            # Decode license key
            license_json = base64.b64decode(license_key).decode('utf-8')
            license_data = json.loads(license_json)
            
            payload_json = license_data['payload']
            signature = license_data['signature']
            payload = json.loads(payload_json)
            
            # Verify model ID matches
            if payload['modelId'] != model_id:
                return {
                    'valid': False,
                    'error': f"Model ID mismatch: expected {model_id}, got {payload['modelId']}"
                }
            
            # Verify signature
            payload_bytes = payload_json.encode('utf-8')
            
            if public_key_path and os.path.exists(public_key_path):
                # RSA signature verification
                with open(public_key_path, 'rb') as f:
                    public_key_data = f.read()
                
                public_key = load_pem_public_key(
                    public_key_data,
                    backend=self.backend
                )
                
                try:
                    signature_bytes = base64.b64decode(signature)
                    public_key.verify(
                        signature_bytes,
                        payload_bytes,
                        padding.PSS(
                            mgf=padding.MGF1(hashes.SHA256()),
                            salt_length=padding.PSS.MAX_LENGTH
                        ),
                        hashes.SHA256()
                    )
                except Exception as e:
                    return {
                        'valid': False,
                        'error': f"Signature verification failed: {str(e)}"
                    }
            else:
                # HMAC verification
                secret = os.getenv('MODEL_LICENSE_SECRET', 'default-secret-key')
                expected_signature = hmac.new(
                    secret.encode('utf-8'),
                    payload_bytes,
                    hashlib.sha256
                ).hexdigest()
                
                if signature != expected_signature:
                    return {
                        'valid': False,
                        'error': 'HMAC signature verification failed'
                    }
            
            # Check expiration
            if payload.get('expiresAt'):
                expires_at = datetime.fromisoformat(payload['expiresAt'])
                if datetime.utcnow() > expires_at:
                    return {
                        'valid': False,
                        'error': f"License expired on {expires_at.isoformat()}"
                    }
            
            # License is valid
            return {
                'valid': True,
                'payload': payload,
                'modelId': payload['modelId'],
                'tenant': payload.get('tenant'),
                'issuedAt': payload.get('issuedAt'),
                'expiresAt': payload.get('expiresAt'),
                'maxActivations': payload.get('maxActivations', 1),
                'metadata': payload.get('metadata', {})
            }
            
        except Exception as e:
            return {
                'valid': False,
                'error': f"License validation error: {str(e)}"
            }
    
    def extract_license_info(self, license_key: str) -> Dict[str, Any]:
        """
        Extract license information without validation.
        
        Args:
            license_key: Base64-encoded license key
            
        Returns:
            License information
        """
        try:
            license_json = base64.b64decode(license_key).decode('utf-8')
            license_data = json.loads(license_json)
            payload = json.loads(license_data['payload'])
            
            return {
                'modelId': payload.get('modelId'),
                'tenant': payload.get('tenant'),
                'issuedAt': payload.get('issuedAt'),
                'expiresAt': payload.get('expiresAt'),
                'maxActivations': payload.get('maxActivations', 1),
                'metadata': payload.get('metadata', {})
            }
        except Exception as e:
            return {
                'error': f"Failed to extract license info: {str(e)}"
            }


class ModelLicenseManager:
    """
    Manage model licenses for a local installation.
    """
    
    def __init__(self, licenses_dir: str = './data/licenses'):
        self.licenses_dir = licenses_dir
        self.licenses_file = os.path.join(licenses_dir, 'model-licenses.json')
        self.activations_file = os.path.join(licenses_dir, 'activations.json')
        self.licenses = {}
        self.activations = {}
    
    def initialize(self):
        """Initialize license manager."""
        os.makedirs(self.licenses_dir, exist_ok=True)
        self.load_licenses()
        self.load_activations()
    
    def load_licenses(self):
        """Load licenses from disk."""
        if os.path.exists(self.licenses_file):
            try:
                with open(self.licenses_file, 'r') as f:
                    self.licenses = json.load(f)
            except Exception:
                self.licenses = {}
        else:
            self.licenses = {}
    
    def save_licenses(self):
        """Save licenses to disk."""
        with open(self.licenses_file, 'w') as f:
            json.dump(self.licenses, f, indent=2)
    
    def load_activations(self):
        """Load activations from disk."""
        if os.path.exists(self.activations_file):
            try:
                with open(self.activations_file, 'r') as f:
                    self.activations = json.load(f)
            except Exception:
                self.activations = {}
        else:
            self.activations = {}
    
    def save_activations(self):
        """Save activations to disk."""
        with open(self.activations_file, 'w') as f:
            json.dump(self.activations, f, indent=2)
    
    def activate_license(
        self,
        license_key: str,
        model_id: str,
        public_key_path: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Activate a license for a model.
        
        Args:
            license_key: License key
            model_id: Model ID
            public_key_path: Public key for verification
            
        Returns:
            Activation result
        """
        # Validate license
        license_validator = ModelLicense()
        validation = license_validator.validate_license_key(
            license_key,
            model_id,
            public_key_path
        )
        
        if not validation['valid']:
            return {
                'success': False,
                'error': validation.get('error', 'License validation failed')
            }
        
        payload = validation['payload']
        max_activations = payload.get('maxActivations', 1)
        
        # Check activation count
        model_activations = self.activations.get(model_id, [])
        if len(model_activations) >= max_activations:
            return {
                'success': False,
                'error': f"Maximum activations ({max_activations}) reached for this license"
            }
        
        # Check if already activated
        for activation in model_activations:
            if activation.get('licenseKey') == license_key:
                return {
                    'success': False,
                    'error': 'License already activated'
                }
        
        # Create activation record
        activation = {
            'licenseKey': license_key,
            'modelId': model_id,
            'activatedAt': datetime.utcnow().isoformat(),
            'tenant': payload.get('tenant'),
            'expiresAt': payload.get('expiresAt'),
            'metadata': payload.get('metadata', {})
        }
        
        # Store activation
        if model_id not in self.activations:
            self.activations[model_id] = []
        self.activations[model_id].append(activation)
        
        # Store license
        self.licenses[model_id] = {
            'licenseKey': license_key,
            'payload': payload,
            'activatedAt': activation['activatedAt']
        }
        
        # Save to disk
        self.save_licenses()
        self.save_activations()
        
        return {
            'success': True,
            'activation': activation,
            'remainingActivations': max_activations - len(self.activations[model_id])
        }
    
    def check_license(self, model_id: str) -> Dict[str, Any]:
        """
        Check if a model has a valid license.
        
        Args:
            model_id: Model ID
            
        Returns:
            License status
        """
        if model_id not in self.licenses:
            return {
                'licensed': False,
                'error': 'No license found for model'
            }
        
        license_info = self.licenses[model_id]
        payload = license_info.get('payload', {})
        
        # Check expiration
        if payload.get('expiresAt'):
            expires_at = datetime.fromisoformat(payload['expiresAt'])
            if datetime.utcnow() > expires_at:
                return {
                    'licensed': False,
                    'error': f"License expired on {expires_at.isoformat()}"
                }
        
        return {
            'licensed': True,
            'license': license_info,
            'expiresAt': payload.get('expiresAt'),
            'tenant': payload.get('tenant')
        }
    
    def list_licenses(self) -> Dict[str, Any]:
        """
        List all activated licenses.
        
        Returns:
            Dictionary of model IDs to license info
        """
        return self.licenses
    
    def revoke_license(self, model_id: str) -> Dict[str, Any]:
        """
        Revoke a license for a model.
        
        Args:
            model_id: Model ID
            
        Returns:
            Revocation result
        """
        if model_id not in self.licenses:
            return {
                'success': False,
                'error': 'No license found for model'
            }
        
        # Remove license
        del self.licenses[model_id]
        
        # Remove activations
        if model_id in self.activations:
            del self.activations[model_id]
        
        # Save to disk
        self.save_licenses()
        self.save_activations()
        
        return {
            'success': True,
            'message': f"License revoked for model {model_id}"
        }


def generate_license_key(
    model_id: str,
    tenant: str = 'default',
    expires_at: Optional[datetime] = None,
    max_activations: int = 1,
    private_key_path: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None
) -> str:
    """
    Convenience function to generate a license key.
    """
    license_manager = ModelLicense()
    return license_manager.generate_license_key(
        model_id,
        tenant,
        expires_at,
        max_activations,
        private_key_path,
        metadata
    )


def validate_license_key(
    license_key: str,
    model_id: str,
    public_key_path: Optional[str] = None
) -> Dict[str, Any]:
    """
    Convenience function to validate a license key.
    """
    license_manager = ModelLicense()
    return license_manager.validate_license_key(
        license_key,
        model_id,
        public_key_path
    )

