#!/usr/bin/env python3
"""
Generate Sprint Board CSV and Weekly Status Email
Reads TODO items and generates sprint planning artifacts
"""
import csv
import sys
from datetime import datetime, timedelta
from pathlib import Path

def read_todos_from_markdown(repo_root):
    """Extract TODO items from markdown files"""
    todos = []
    
    # Look for TODO patterns in markdown files
    for md_file in Path(repo_root).rglob('*.md'):
        if 'node_modules' in str(md_file):
            continue
        
        try:
            with open(md_file, 'r') as f:
                lines = f.readlines()
                for i, line in enumerate(lines, 1):
                    if '- [ ]' in line or '- [ ] TODO' in line.lower():
                        todo_text = line.split('- [ ]')[-1].strip()
                        todos.append({
                            'task': todo_text,
                            'file': str(md_file.relative_to(repo_root)),
                            'line': i,
                            'priority': 'Medium',  # Default
                            'assignee': '',
                            'status': 'To Do'
                        })
        except:
            pass
    
    return todos

def generate_sprint_board_csv(todos, output_path):
    """Generate CSV for Jira/import"""
    with open(output_path, 'w', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['Summary', 'Description', 'Issue Type', 'Priority', 'Assignee', 'Status', 'Labels'])
        
        for todo in todos:
            writer.writerow([
                todo['task'][:100],  # Summary
                f"File: {todo['file']}, Line: {todo['line']}",  # Description
                'Task',  # Issue Type
                todo['priority'],
                todo['assignee'],
                todo['status'],
                'generated'
            ])

def generate_weekly_status_email(todos, output_path):
    """Generate weekly status email markdown"""
    completed = [t for t in todos if t['status'] in ['Done', 'Completed']]
    in_progress = [t for t in todos if t['status'] in ['In Progress', 'In Review']]
    todo = [t for t in todos if t['status'] == 'To Do']
    
    with open(output_path, 'w') as f:
        f.write(f"# Weekly Status Report - {datetime.now().strftime('%Y-%m-%d')}\n\n")
        f.write("## Summary\n\n")
        f.write(f"- **Total Tasks:** {len(todos)}\n")
        f.write(f"- **Completed:** {len(completed)}\n")
        f.write(f"- **In Progress:** {len(in_progress)}\n")
        f.write(f"- **To Do:** {len(todo)}\n\n")
        
        f.write("## Completed This Week\n\n")
        if completed:
            for task in completed[:10]:  # Top 10
                f.write(f"- ✅ {task['task']}\n")
        else:
            f.write("None\n")
        f.write("\n")
        
        f.write("## In Progress\n\n")
        if in_progress:
            for task in in_progress:
                f.write(f"- 🔄 {task['task']}\n")
        else:
            f.write("None\n")
        f.write("\n")
        
        f.write("## Next Week Priorities\n\n")
        if todo:
            for task in todo[:10]:  # Top 10
                f.write(f"- 📋 {task['task']}\n")
        else:
            f.write("None\n")
        f.write("\n")
        
        f.write("## Blockers\n\n")
        f.write("None\n\n")
        
        f.write("## Metrics\n\n")
        completion_rate = (len(completed) / len(todos) * 100) if todos else 0
        f.write(f"- **Completion Rate:** {completion_rate:.1f}%\n")
        f.write(f"- **Velocity:** {len(completed)} tasks/week\n\n")

def main():
    repo_root = sys.argv[1] if len(sys.argv) > 1 else '.'
    
    print("📋 Reading TODO items from markdown files...")
    todos = read_todos_from_markdown(repo_root)
    
    print(f"   Found {len(todos)} TODO items")
    
    # Generate sprint board CSV
    csv_path = 'sprint_board.csv'
    generate_sprint_board_csv(todos, csv_path)
    print(f"✅ Sprint board CSV generated: {csv_path}")
    
    # Generate weekly status email
    email_path = 'weekly_status_email.md'
    generate_weekly_status_email(todos, email_path)
    print(f"✅ Weekly status email generated: {email_path}")
    
    return 0

if __name__ == '__main__':
    sys.exit(main())

