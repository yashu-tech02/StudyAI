import React, { useEffect, useState } from 'react';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { documentsApi, plannerApi, getErrorMessage } from '../services/api';

const STUDY_TIMES = [
  'Morning (6:00 AM - 9:00 AM)',
  'Midday (11:00 AM - 2:00 PM)',
  'Afternoon (2:00 PM - 5:00 PM)',
  'Evening (6:00 PM - 9:00 PM)',
  'Night (9:00 PM - 11:30 PM)',
];

export default function PlannerPage() {
  const [schedules, setSchedules] = useState([]);
  const [activeSchedule, setActiveSchedule] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Form state for new schedule
  const defaultExamDate = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
  const [title, setTitle] = useState('Midterm / Final Exam Study Plan');
  const [examDate, setExamDate] = useState(defaultExamDate);
  const [hoursPerDay, setHoursPerDay] = useState(2.5);
  const [preferredTime, setPreferredTime] = useState(STUDY_TIMES[3]);
  const [topics, setTopics] = useState([
    { subject: 'Engineering', topic: 'Core Principles & Definitions', difficulty: 'medium' },
  ]);

  // Task filter & edit state
  const [viewFilter, setViewFilter] = useState('all'); // all | pending | completed
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTask, setNewTask] = useState({
    scheduled_date: new Date().toISOString().split('T')[0],
    time_slot: STUDY_TIMES[3],
    subject: '',
    topic: '',
    task_type: 'revision',
    difficulty: 'medium',
    duration_minutes: 45,
  });

  useEffect(() => {
    async function init() {
      try {
        const [scheds, docs] = await Promise.all([plannerApi.listSchedules(), documentsApi.list()]);
        setSchedules(scheds);
        setDocuments(docs);
        if (scheds.length > 0) setActiveSchedule(scheds[0]);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  const importTopicsFromDoc = (docId) => {
    const doc = documents.find((d) => String(d.id) === String(docId));
    if (!doc) return;
    const subjectName = doc.original_filename.replace(/\.[^.]+$/, '');
    const imported = (doc.topics?.length ? doc.topics : [subjectName]).map((t) => ({
      subject: subjectName,
      topic: t,
      difficulty: 'medium',
    }));
    setTopics(imported);
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    const validTopics = topics.filter((t) => t.subject.trim() && t.topic.trim());
    if (validTopics.length === 0) {
      setError('Please add at least one subject and topic.');
      return;
    }
    const subjects = Array.from(new Set(validTopics.map((t) => t.subject.trim())));
    setCreating(true);
    try {
      const created = await plannerApi.createSchedule({
        title,
        exam_date: examDate,
        subjects,
        topics: validTopics,
        available_hours_per_day: Number(hoursPerDay),
        preferred_study_time: preferredTime,
      });
      setSchedules((prev) => [created, ...prev]);
      setActiveSchedule(created);
      setStatusMsg(`Generated personalized timetable with ${created.total_tasks} daily tasks!`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const syncUpdatedTask = (updatedTask) => {
    const updateSched = (s) => {
      const nextTasks = s.tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t));
      return {
        ...s,
        tasks: nextTasks,
        completed_tasks: nextTasks.filter((t) => t.is_completed).length,
      };
    };
    setSchedules((prev) => prev.map((s) => (s.id === updatedTask.schedule_id ? updateSched(s) : s)));
    setActiveSchedule((prev) => (prev?.id === updatedTask.schedule_id ? updateSched(prev) : prev));
  };

  const handleToggleComplete = async (task) => {
    try {
      const updated = await plannerApi.updateTask(task.id, { is_completed: !task.is_completed });
      syncUpdatedTask(updated);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleSaveEdit = async (taskId) => {
    try {
      const updated = await plannerApi.updateTask(taskId, {
        scheduled_date: editForm.scheduled_date,
        subject: editForm.subject,
        topic: editForm.topic,
        duration_minutes: Number(editForm.duration_minutes),
        difficulty: editForm.difficulty,
      });
      syncUpdatedTask(updated);
      setEditingTaskId(null);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDeleteTask = async (task) => {
    try {
      await plannerApi.deleteTask(task.id);
      const removeFromSched = (s) => {
        const nextTasks = s.tasks.filter((t) => t.id !== task.id);
        return {
          ...s,
          tasks: nextTasks,
          total_tasks: nextTasks.length,
          completed_tasks: nextTasks.filter((t) => t.is_completed).length,
        };
      };
      setSchedules((prev) => prev.map((s) => (s.id === task.schedule_id ? removeFromSched(s) : s)));
      setActiveSchedule((prev) => (prev?.id === task.schedule_id ? removeFromSched(prev) : prev));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!activeSchedule) return;
    try {
      const created = await plannerApi.addTask(activeSchedule.id, {
        ...newTask,
        duration_minutes: Number(newTask.duration_minutes),
      });
      const addToSched = (s) => {
        const nextTasks = [...s.tasks, created].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
        return { ...s, tasks: nextTasks, total_tasks: nextTasks.length };
      };
      setSchedules((prev) => prev.map((s) => (s.id === activeSchedule.id ? addToSched(s) : s)));
      setActiveSchedule((prev) => addToSched(prev));
      setShowAddTask(false);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDeleteSchedule = async (schedId) => {
    if (!window.confirm('Delete this study schedule and all its tasks?')) return;
    try {
      await plannerApi.deleteSchedule(schedId);
      const next = schedules.filter((s) => s.id !== schedId);
      setSchedules(next);
      if (activeSchedule?.id === schedId) setActiveSchedule(next[0] || null);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const filteredTasks = (activeSchedule?.tasks || []).filter((t) => {
    if (viewFilter === 'pending') return !t.is_completed;
    if (viewFilter === 'completed') return t.is_completed;
    return true;
  });

  const revisionReminders = (activeSchedule?.tasks || [])
    .filter((t) => !t.is_completed && (t.task_type === 'revision' || t.difficulty === 'hard'))
    .slice(0, 3);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Personalized Study Planner</h1>
          <p className="page-subtitle">
            Build an adaptive timetable that prioritizes difficult subjects and your weakest quiz topics.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(300px, 1fr) minmax(0, 1.7fr)', alignItems: 'start' }}>
        {/* Schedule Generator Form */}
        <div className="card">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '14px' }}>Create Study Schedule</h2>
          <form onSubmit={handleCreateSchedule}>
            <div className="form-group">
              <label className="form-label">Plan Title</label>
              <input className="form-input" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>

            <div className="grid-2" style={{ gap: '10px' }}>
              <div className="form-group">
                <label className="form-label">Examination Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={examDate}
                  min={todayStr}
                  onChange={(e) => setExamDate(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Hours / Day</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="14"
                  className="form-input"
                  value={hoursPerDay}
                  onChange={(e) => setHoursPerDay(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Preferred Study Time</label>
              <select className="form-select" value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)}>
                {STUDY_TIMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {documents.length > 0 && (
              <div className="form-group">
                <label className="form-label">Quick-Import Topics From Uploaded Notes</label>
                <select className="form-select" defaultValue="" onChange={(e) => importTopicsFromDoc(e.target.value)}>
                  <option value="">-- Optional: Import topics from a document --</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.original_filename}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ marginBottom: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <label className="form-label" style={{ marginBottom: 0 }}>Subjects &amp; Topics</label>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() =>
                    setTopics((prev) => [...prev, { subject: prev[0]?.subject || 'Subject', topic: '', difficulty: 'medium' }])
                  }
                >
                  <Plus size={14} /> Add Topic
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {topics.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '10px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      background: '#f8fafc',
                      display: 'grid',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <input
                        className="form-input"
                        placeholder="Subject"
                        value={item.subject}
                        onChange={(e) =>
                          setTopics((prev) => prev.map((x, i) => (i === idx ? { ...x, subject: e.target.value } : x)))
                        }
                        required
                      />
                      <select
                        className="form-select"
                        value={item.difficulty}
                        onChange={(e) =>
                          setTopics((prev) => prev.map((x, i) => (i === idx ? { ...x, difficulty: e.target.value } : x)))
                        }
                      >
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        className="form-input"
                        placeholder="Topic name (e.g. Second Law of Thermodynamics)"
                        value={item.topic}
                        onChange={(e) =>
                          setTopics((prev) => prev.map((x, i) => (i === idx ? { ...x, topic: e.target.value } : x)))
                        }
                        required
                      />
                      {topics.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setTopics((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={creating}>
              <Sparkles size={16} />
              {creating ? 'Building Schedule...' : 'Generate Personalized Timetable'}
            </button>
          </form>
        </div>

        {/* Active Schedule & Tasks */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {schedules.length > 1 && (
            <div className="card" style={{ padding: '14px 18px' }}>
              <label className="form-label">Select Saved Study Plan</label>
              <select
                className="form-select"
                value={activeSchedule?.id || ''}
                onChange={(e) => setActiveSchedule(schedules.find((s) => String(s.id) === e.target.value))}
              >
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} (Exam: {s.exam_date})
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeSchedule ? (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                <div>
                  <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{activeSchedule.title}</h2>
                  <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                    Exam Date: <strong>{activeSchedule.exam_date}</strong> • {activeSchedule.available_hours_per_day} hrs/day •{' '}
                    {activeSchedule.preferred_study_time}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn btn-soft btn-sm" onClick={() => setShowAddTask((v) => !v)}>
                    <Plus size={14} /> Add Task
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => handleDeleteSchedule(activeSchedule.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {/* Progress */}
              <div style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 600, marginBottom: '6px' }}>
                  <span>Schedule Progress</span>
                  <span>
                    {activeSchedule.completed_tasks} / {activeSchedule.total_tasks} tasks completed
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${
                        activeSchedule.total_tasks
                          ? Math.round((activeSchedule.completed_tasks / activeSchedule.total_tasks) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Revision Reminders */}
              {revisionReminders.length > 0 && (
                <div className="alert alert-info" style={{ marginBottom: '16px' }}>
                  <Bell size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div style={{ fontSize: '0.86rem' }}>
                    <strong>Revision Reminders:</strong> Prioritize{' '}
                    {revisionReminders.map((r) => `${r.topic} (${r.scheduled_date})`).join(', ')}.
                  </div>
                </div>
              )}

              {/* Add Custom Task Form */}
              {showAddTask && (
                <form
                  onSubmit={handleAddTask}
                  style={{
                    padding: '14px',
                    borderRadius: '12px',
                    background: '#f8fafc',
                    border: '1px solid var(--border-color)',
                    marginBottom: '16px',
                  }}
                >
                  <div className="grid-2" style={{ gap: '10px', marginBottom: '10px' }}>
                    <input
                      type="date"
                      className="form-input"
                      value={newTask.scheduled_date}
                      onChange={(e) => setNewTask((p) => ({ ...p, scheduled_date: e.target.value }))}
                      required
                    />
                    <input
                      className="form-input"
                      placeholder="Subject"
                      value={newTask.subject}
                      onChange={(e) => setNewTask((p) => ({ ...p, subject: e.target.value }))}
                      required
                    />
                    <input
                      className="form-input"
                      placeholder="Topic"
                      value={newTask.topic}
                      onChange={(e) => setNewTask((p) => ({ ...p, topic: e.target.value }))}
                      required
                    />
                    <input
                      type="number"
                      min="10"
                      max="240"
                      className="form-input"
                      placeholder="Minutes"
                      value={newTask.duration_minutes}
                      onChange={(e) => setNewTask((p) => ({ ...p, duration_minutes: e.target.value }))}
                      required
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save Task
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAddTask(false)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Filter Tabs */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
                {['all', 'pending', 'completed'].map((f) => (
                  <button
                    key={f}
                    className={`btn btn-sm ${viewFilter === f ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setViewFilter(f)}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>

              {/* Tasks List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '560px', overflowY: 'auto' }}>
                {filteredTasks.map((task) => {
                  const isEditing = editingTaskId === task.id;
                  return (
                    <div
                      key={task.id}
                      style={{
                        padding: '13px 14px',
                        borderRadius: '12px',
                        border: '1px solid var(--border-color)',
                        background: task.is_completed ? '#f0fdf4' : '#ffffff',
                      }}
                    >
                      {isEditing ? (
                        <div style={{ display: 'grid', gap: '8px' }}>
                          <div className="grid-2" style={{ gap: '8px' }}>
                            <input
                              type="date"
                              className="form-input"
                              value={editForm.scheduled_date}
                              onChange={(e) => setEditForm((p) => ({ ...p, scheduled_date: e.target.value }))}
                            />
                            <input
                              type="number"
                              className="form-input"
                              value={editForm.duration_minutes}
                              onChange={(e) => setEditForm((p) => ({ ...p, duration_minutes: e.target.value }))}
                            />
                            <input
                              className="form-input"
                              value={editForm.subject}
                              onChange={(e) => setEditForm((p) => ({ ...p, subject: e.target.value }))}
                            />
                            <input
                              className="form-input"
                              value={editForm.topic}
                              onChange={(e) => setEditForm((p) => ({ ...p, topic: e.target.value }))}
                            />
                          </div>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button className="btn btn-primary btn-sm" onClick={() => handleSaveEdit(task.id)}>
                              <Save size={13} /> Save
                            </button>
                            <button className="btn btn-secondary btn-sm" onClick={() => setEditingTaskId(null)}>
                              <X size={13} /> Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                            <button
                              type="button"
                              onClick={() => handleToggleComplete(task)}
                              style={{ background: 'none', border: 'none', padding: '2px 0', color: task.is_completed ? '#059669' : '#94a3b8' }}
                              aria-label="Toggle task completion"
                            >
                              {task.is_completed ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                            </button>
                            <div>
                              <div
                                style={{
                                  fontWeight: 700,
                                  fontSize: '0.95rem',
                                  textDecoration: task.is_completed ? 'line-through' : 'none',
                                }}
                              >
                                {task.topic}
                              </div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                                {task.subject} • {task.scheduled_date} • {task.duration_minutes} min • {task.time_slot}
                              </div>
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                                <span className="badge badge-blue">{task.task_type.replace('_', ' ')}</span>
                                <span
                                  className={`badge ${
                                    task.difficulty === 'hard'
                                      ? 'badge-red'
                                      : task.difficulty === 'medium'
                                      ? 'badge-amber'
                                      : 'badge-green'
                                  }`}
                                >
                                  {task.difficulty}
                                </span>
                                {task.priority_reason && (
                                  <span className="badge badge-slate">{task.priority_reason}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditingTaskId(task.id);
                                setEditForm({
                                  scheduled_date: task.scheduled_date,
                                  subject: task.subject,
                                  topic: task.topic,
                                  duration_minutes: task.duration_minutes,
                                  difficulty: task.difficulty,
                                });
                              }}
                              aria-label="Edit task"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteTask(task)}
                              aria-label="Delete task"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)' }}>
              <CalendarDays size={38} style={{ marginBottom: '10px', opacity: 0.6 }} />
              <p>{loading ? 'Loading study schedules...' : 'Create your first personalized study schedule on the left.'}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
