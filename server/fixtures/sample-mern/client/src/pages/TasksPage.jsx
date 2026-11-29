import { useEffect, useState } from 'react';
import api from '../lib/api';

export default function TasksPage() {
  const [tasks, setTasks] = useState([]);

  useEffect(() => {
    api.get('/tasks').then((res) => setTasks(res.data.tasks || []));
  }, []);

  async function addTask(title) {
    await api.post('/tasks', { title });
  }

  async function toggleTask(id, completed) {
    await api.put(`/tasks/${id}`, { completed });
  }

  async function removeTask(id) {
    await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
  }

  return (
    <section>
      <button type="button" onClick={() => addTask('Write tests')}>
        Add
      </button>
      {tasks.map((t) => (
        <div key={t._id}>
          <span>{t.title}</span>
          <button type="button" onClick={() => toggleTask(t._id, !t.completed)}>
            Toggle
          </button>
          <button type="button" onClick={() => removeTask(t._id)}>
            Delete
          </button>
        </div>
      ))}
    </section>
  );
}
