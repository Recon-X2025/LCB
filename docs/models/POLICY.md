# Model Policy Guard

## Overview

The Model Policy Guard provides a deterministic rule engine to block certain model inputs/outputs per tenant policy. Policies are evaluated locally with no ML-based decisions - all rules are explicit and deterministic.

## Features

- **Deterministic Rules**: All policy rules are explicit and deterministic (no ML)
- **Tenant-Based**: Policies are scoped per tenant
- **Input/Output Validation**: Can validate both inputs and outputs
- **Model Restrictions**: Can restrict which models can be used
- **Violation Logging**: All violations are logged to audit system
- **DSL Support**: Simple JSON-based policy definition language

## Policy DSL

### Policy Structure

```json
{
  "tenant": "tenant-id",
  "rules": [
    {
      "id": "rule-id",
      "name": "Rule Name (optional)",
      "type": "input|output|model",
      "action": "allow|block|log",
      "condition": {
        // Condition-specific fields
      }
    }
  ],
  "createdAt": "2024-01-01T00:00:00Z"
}
```

### Rule Types

#### 1. Input Rules

Validate model inputs before inference.

**Condition Fields:**
- `maxSize`: Maximum input size in bytes
- `forbiddenKeys`: Array of keys that must not be present
- `requiredKeys`: Array of keys that must be present
- `valueConstraints`: Array of value constraints
- `patterns`: Array of regex patterns

**Example:**

```json
{
  "id": "input-size-limit",
  "type": "input",
  "action": "block",
  "condition": {
    "maxSize": 10000,
    "forbiddenKeys": ["password", "secret", "apiKey"],
    "requiredKeys": ["userId", "data"]
  }
}
```

#### 2. Output Rules

Validate model outputs after inference.

**Condition Fields:**
- `maxSize`: Maximum output size in bytes
- `forbiddenKeys`: Array of keys that must not be present
- `valueConstraints`: Array of value constraints
- `patterns`: Array of regex patterns

**Example:**

```json
{
  "id": "output-validation",
  "type": "output",
  "action": "block",
  "condition": {
    "maxSize": 50000,
    "forbiddenKeys": ["sensitive", "private"]
  }
}
```

#### 3. Model Rules

Restrict which models can be used.

**Condition Fields:**
- `allowedModels`: Array of allowed model IDs
- `blockedModels`: Array of blocked model IDs
- `modelIdPattern`: Regex pattern for model ID

**Example:**

```json
{
  "id": "model-restriction",
  "type": "model",
  "action": "block",
  "condition": {
    "allowedModels": ["model-1", "model-2"],
    "blockedModels": ["model-3"]
  }
}
```

### Value Constraints

Value constraints allow fine-grained validation of specific fields.

**Operators:**
- `equals`: Value must equal
- `notEquals`: Value must not equal
- `greaterThan`: Value must be greater than
- `lessThan`: Value must be less than
- `contains`: String must contain value
- `notContains`: String must not contain value
- `in`: Value must be in array
- `notIn`: Value must not be in array

**Example:**

```json
{
  "id": "value-constraint",
  "type": "input",
  "action": "block",
  "condition": {
    "valueConstraints": [
      {
        "path": "user.role",
        "operator": "in",
        "value": ["admin", "user"]
      },
      {
        "path": "data.type",
        "operator": "notEquals",
        "value": "forbidden"
      }
    ]
  }
}
```

### Pattern Matching

Regex patterns can be used to validate string values.

**Example:**

```json
{
  "id": "email-pattern",
  "type": "input",
  "action": "block",
  "condition": {
    "patterns": [
      {
        "path": "email",
        "regex": "^[\\w-\\.]+@([\\w-]+\\.)+[\\w-]{2,4}$",
        "flags": "i"
      }
    ]
  }
}
```

### Rule Actions

- **`allow`**: Allow if condition passes (default behavior)
- **`block`**: Block if condition fails (stops evaluation)
- **`log`**: Log violation but don't block

## Usage

### Setting a Policy

#### Using CLI

```bash
# Set policy from file
localcloud model policy set tenant-1 --file policy.json

# Set policy from rule JSON
localcloud model policy set tenant-1 --rule '{"id":"rule-1","type":"input","action":"block","condition":{"maxSize":1000}}'
```

#### Policy File Example

`policy.json`:

```json
{
  "tenant": "tenant-1",
  "rules": [
    {
      "id": "block-large-inputs",
      "name": "Block Large Inputs",
      "type": "input",
      "action": "block",
      "condition": {
        "maxSize": 10000
      }
    },
    {
      "id": "block-forbidden-keys",
      "name": "Block Forbidden Keys",
      "type": "input",
      "action": "block",
      "condition": {
        "forbiddenKeys": ["password", "secret", "apiKey"]
      }
    },
    {
      "id": "restrict-models",
      "name": "Restrict Models",
      "type": "model",
      "action": "block",
      "condition": {
        "allowedModels": ["model-1", "model-2"]
      }
    }
  ]
}
```

### Getting a Policy

```bash
# Get policy
localcloud model policy get tenant-1

# Get policy as JSON
localcloud model policy get tenant-1 --json
```

### Listing Policies

```bash
# List all policies
localcloud model policy list

# List as JSON
localcloud model policy list --json
```

### Deleting a Policy

```bash
localcloud model policy delete tenant-1
```

## Policy Evaluation

### Evaluation Flow

1. **Input Validation**: Before inference, input rules are evaluated
2. **Model Validation**: Model rules are evaluated
3. **Inference Execution**: If all checks pass, inference runs
4. **Output Validation**: After inference, output rules are evaluated
5. **Violation Logging**: Any violations are logged to audit system

### Evaluation Order

Rules are evaluated in order. If a rule with `action: "block"` fails, evaluation stops and the request is blocked.

### No Policy Behavior

If no policy exists for a tenant, all requests are allowed (fail open).

## Examples

### Example 1: Block Sensitive Data

```json
{
  "tenant": "secure-tenant",
  "rules": [
    {
      "id": "no-sensitive-input",
      "type": "input",
      "action": "block",
      "condition": {
        "forbiddenKeys": ["password", "ssn", "creditCard", "secret"]
      }
    },
    {
      "id": "no-sensitive-output",
      "type": "output",
      "action": "block",
      "condition": {
        "forbiddenKeys": ["password", "ssn", "creditCard", "secret"]
      }
    }
  ]
}
```

### Example 2: Size Limits

```json
{
  "tenant": "limited-tenant",
  "rules": [
    {
      "id": "input-size",
      "type": "input",
      "action": "block",
      "condition": {
        "maxSize": 5000
      }
    },
    {
      "id": "output-size",
      "type": "output",
      "action": "block",
      "condition": {
        "maxSize": 10000
      }
    }
  ]
}
```

### Example 3: Model Restrictions

```json
{
  "tenant": "restricted-tenant",
  "rules": [
    {
      "id": "allowed-models",
      "type": "model",
      "action": "block",
      "condition": {
        "allowedModels": ["approved-model-1", "approved-model-2"]
      }
    }
  ]
}
```

### Example 4: Value Validation

```json
{
  "tenant": "validated-tenant",
  "rules": [
    {
      "id": "user-role-check",
      "type": "input",
      "action": "block",
      "condition": {
        "valueConstraints": [
          {
            "path": "user.role",
            "operator": "in",
            "value": ["admin", "user"]
          }
        ]
      }
    },
    {
      "id": "data-type-check",
      "type": "input",
      "action": "block",
      "condition": {
        "valueConstraints": [
          {
            "path": "data.type",
            "operator": "notEquals",
            "value": "forbidden"
          }
        ]
      }
    }
  ]
}
```

### Example 5: Pattern Validation

```json
{
  "tenant": "pattern-tenant",
  "rules": [
    {
      "id": "email-format",
      "type": "input",
      "action": "block",
      "condition": {
        "patterns": [
          {
            "path": "email",
            "regex": "^[\\w-\\.]+@([\\w-]+\\.)+[\\w-]{2,4}$"
          }
        ]
      }
    }
  ]
}
```

## Violation Handling

### Blocking

When a rule with `action: "block"` fails:
- Request is immediately blocked
- Error returned: `POLICY_VIOLATION: <reason>`
- Violation logged to audit system
- No inference executed (for input/model rules)

### Logging

When a rule with `action: "log"` fails:
- Violation is logged
- Request continues (not blocked)
- Useful for monitoring without blocking

### Violation Logs

All violations are logged to the model audit system with:
- Policy violation flag
- Rule ID and name
- Violation reason
- Input/output hashes
- Timestamp

## Best Practices

### 1. Start with Logging

Begin with `action: "log"` to monitor violations before blocking:

```json
{
  "id": "monitor-large-inputs",
  "type": "input",
  "action": "log",
  "condition": {
    "maxSize": 10000
  }
}
```

### 2. Use Descriptive Rule IDs

Use clear, descriptive rule IDs:

```json
{
  "id": "block-sensitive-data-input",
  "name": "Block Sensitive Data in Input"
}
```

### 3. Order Rules by Priority

Place blocking rules first, logging rules last:

```json
{
  "rules": [
    {
      "id": "critical-block",
      "action": "block"
    },
    {
      "id": "monitor-only",
      "action": "log"
    }
  ]
}
```

### 4. Test Policies

Test policies with sample inputs before deploying:

```bash
# Test with sample input
localcloud model policy test tenant-1 --input '{"data":"test"}'
```

### 5. Document Policies

Include clear names and comments in policy files:

```json
{
  "rules": [
    {
      "id": "block-pii",
      "name": "Block PII in Inputs",
      "description": "Prevents personally identifiable information from being sent to models"
    }
  ]
}
```

## Troubleshooting

### Issue: Policy Not Applied

**Solution**: 
- Verify policy is set for correct tenant
- Check policy syntax is valid
- Ensure policy engine is initialized

### Issue: False Positives

**Solution**: 
- Review rule conditions
- Use `action: "log"` to monitor before blocking
- Adjust constraint values

### Issue: Policy Too Restrictive

**Solution**: 
- Use `allowedModels` instead of `blockedModels`
- Relax size limits
- Remove unnecessary constraints

### Issue: Nested Path Not Working

**Solution**: 
- Verify path uses dot notation (e.g., `user.role`)
- Check that path exists in input/output
- Test with simple paths first

## API

### Policy Evaluation

Policies are automatically evaluated during inference:

```javascript
// Policy check happens automatically in inference runner
const result = await inferenceRunner.runInference(modelId, input, {
  tenant: 'tenant-1'
});

// If policy violation, error is thrown:
// Error: POLICY_VIOLATION: <reason>
```

### Programmatic Policy Management

```javascript
const { getModelPolicyEngine } = require('./policy/ModelPolicyEngine.js');
const engine = getModelPolicyEngine();

// Set policy
await engine.setPolicy('tenant-1', policy);

// Get policy
const policy = await engine.getPolicy('tenant-1');

// Check policy
const result = await engine.checkPolicy('tenant-1', 'model-1', input, output);

// Delete policy
await engine.deletePolicy('tenant-1');
```

## Security Considerations

### Fail Open

- If policy evaluation fails, request is allowed (fail open)
- This prevents policy bugs from blocking legitimate requests
- Monitor policy evaluation errors

### Deterministic Rules

- All rules are deterministic (no ML)
- Rules are explicit and auditable
- No black-box decisions

### Local Evaluation

- All policy evaluation happens locally
- No external policy services
- No network calls during evaluation

## Additional Resources

- [Model Audit Logging](./AUDIT.md)
- [Inference Runtime](./RUNTIME.md)
- [Model Packaging](./PACKAGING.md)

---

**Note**: The policy engine is deterministic and does not use ML. All rules are explicit and auditable.

