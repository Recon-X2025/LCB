# Contributing to Local Cloud in a Box

Thank you for your interest in contributing! This document provides guidelines and instructions for contributing to the project.

## Development Setup

### Prerequisites

- Node.js 20+
- pnpm 8+
- Git

### Getting Started

```bash
# Clone the repository
git clone <repository-url>
cd "Cloud in a Box"

# Install dependencies
pnpm install

# Start development servers
pnpm dev
```

## Development Workflow

### 1. Create a Feature Branch

```bash
git checkout -b feature/your-feature-name
```

### 2. Make Your Changes

- Write clean, maintainable code
- Follow existing code style
- Add JSDoc comments for public APIs
- Update documentation as needed

### 3. Write Tests

- Add unit tests for new functions/modules
- Add integration tests for API endpoints
- Ensure test coverage meets thresholds (80% backend, 70% frontend)

```bash
# Run tests
pnpm test

# Run with coverage
pnpm test:coverage
```

### 4. Lint and Format

```bash
# Check linting
pnpm lint

# Fix linting issues
pnpm lint:fix

# Format code
pnpm format
```

### 5. Commit Your Changes

Use conventional commit messages:

```
feat: add new feature
fix: fix bug
docs: update documentation
test: add tests
refactor: refactor code
```

### 6. Push and Create Pull Request

```bash
git push origin feature/your-feature-name
```

Create a pull request with:
- Clear description of changes
- Reference to related issues
- Test results
- Screenshots (if UI changes)

## Code Standards

### JavaScript/ESM

- Use ES modules (`.js` files)
- Prefer `const` over `let`
- Use async/await for async operations
- Add JSDoc comments for public APIs

### Testing

- Write tests before or alongside code
- Use descriptive test names
- Test edge cases and error conditions
- Mock external dependencies

### Security

- Never commit secrets or credentials
- Validate all user inputs
- Use parameterized queries
- Follow security best practices

### Documentation

- Update README for user-facing changes
- Add JSDoc for new APIs
- Update API documentation (OpenAPI spec)
- Include examples in documentation

## Pull Request Checklist

- [ ] Code follows project style guidelines
- [ ] Tests added/updated and passing
- [ ] Linting passes (`pnpm lint`)
- [ ] Code formatted (`pnpm format`)
- [ ] Documentation updated
- [ ] No secrets or credentials committed
- [ ] Backward compatibility maintained (if applicable)
- [ ] Performance impact considered

## Testing Guidelines

### Unit Tests

- Test individual functions/modules in isolation
- Mock external dependencies
- Test both success and error cases

### Integration Tests

- Test API endpoints
- Test service interactions
- Use test database/storage

### Component Tests

- Test React components
- Test user interactions
- Test edge cases

## Code Review Process

1. All PRs require at least one approval
2. Address review comments promptly
3. Keep PRs focused and small when possible
4. Respond to feedback constructively

## Questions?

- Open an issue for questions
- Check existing documentation
- Review similar code in the codebase

Thank you for contributing! 🎉

