package models

import (
	"strings"
	"time"
)

// Task is what we store and return.
type Task struct {
	ID          int        `json:"id"`
	Title       string     `json:"title"`
	Description string     `json:"description"`
	Status      string     `json:"status"`
	DueDate     *time.Time `json:"due_date,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

// TaskInput is what the client sends us (no id or timestamps).
type TaskInput struct {
	Title       string     `json:"title"`
	Description string     `json:"description"`
	Status      string     `json:"status"`
	DueDate     *time.Time `json:"due_date"`
}

var validStatuses = map[string]bool{
	"pending":     true,
	"in_progress": true,
	"completed":   true,
}

// Validate returns an error message, or "" if the input is fine.
func (t *TaskInput) Validate() string {
	t.Title = strings.TrimSpace(t.Title)
	if t.Title == "" {
		return "title is required"
	}
	if len(t.Title) > 200 {
		return "title must be 200 characters or less"
	}
	if t.Status == "" {
		t.Status = "pending"
	}
	if !validStatuses[t.Status] {
		return "status must be pending, in_progress or completed"
	}
	return ""
}
