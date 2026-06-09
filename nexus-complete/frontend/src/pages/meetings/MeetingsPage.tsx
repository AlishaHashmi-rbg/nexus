import React, { useState, useEffect } from 'react';
import { Calendar, Clock, Video, MapPin, Users, Plus, Check, X, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Avatar } from '../../components/ui/Avatar';
import { meetingApi, userApi } from '../../services/api';
import { Meeting, User } from '../../types';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

const statusColor: Record<string, 'success' | 'warning' | 'error' | 'default'> = {
  accepted: 'success', pending: 'warning', rejected: 'error', cancelled: 'default', completed: 'default'
};

export const MeetingsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    startTime: '',
    endTime: '',
    attendeeIds: [] as string[],
    meetingType: 'video',
    notes: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = async () => {
    setIsLoading(true);
    try {
      const [meetRes, invRes, entRes]: any[] = await Promise.all([
        meetingApi.getMyMeetings(),
        userApi.getInvestors(),
        userApi.getEntrepreneurs()
      ]);
      if (meetRes.success) setMeetings(meetRes.data);
      setUsers([...(invRes.data || []), ...(entRes.data || [])]);
    } catch { toast.error('Failed to load meetings'); }
    finally { setIsLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.startTime || !form.endTime) {
      toast.error('Title, start and end time are required'); return;
    }
    setIsSubmitting(true);
    try {
      const res: any = await meetingApi.schedule(form);
      if (!res.success) throw new Error(res.message);
      toast.success('Meeting scheduled!');
      setShowForm(false);
      setForm({ title: '', description: '', startTime: '', endTime: '', attendeeIds: [], meetingType: 'video', notes: '' });
      await load();
    } catch (err: any) {
      toast.error(err.message || 'Failed to schedule meeting');
    } finally { setIsSubmitting(false); }
  };

  const handleAccept = async (id: string) => {
    try {
      const res: any = await meetingApi.accept(id);
      if (!res.success) throw new Error(res.message);
      toast.success('Meeting accepted!');
      await load();
    } catch (err: any) { toast.error(err.message); }
  };

  const handleReject = async (id: string) => {
    try {
      await meetingApi.reject(id);
      toast.success('Meeting rejected');
      await load();
    } catch (err: any) { toast.error(err.message); }
  };

  const handleCancel = async (id: string) => {
    try {
      await meetingApi.cancel(id);
      toast.success('Meeting cancelled');
      await load();
    } catch (err: any) { toast.error(err.message); }
  };

  const joinVideo = (roomId: string) => {
    navigate(`/video/${roomId}`);
  };

  const upcoming = meetings.filter(m => new Date(m.startTime) >= new Date() && m.status !== 'cancelled');
  const past = meetings.filter(m => new Date(m.startTime) < new Date() || m.status === 'cancelled');

  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <RefreshCw className="animate-spin text-primary-600" size={32} />
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Meetings</h1>
          <p className="text-sm text-gray-500 mt-1">Schedule and manage your meetings</p>
        </div>
        <button
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-2 bg-primary-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-primary-700 transition"
        >
          <Plus size={16} /> Schedule Meeting
        </button>
      </div>

      {/* Schedule Form */}
      {showForm && (
        <Card>
          <CardHeader><h2 className="font-semibold text-gray-900">New Meeting</h2></CardHeader>
          <CardBody>
            <form onSubmit={handleSchedule} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                  <input
                    value={form.title}
                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    placeholder="e.g. Pitch Review Call"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Start Time *</label>
                  <input
                    type="datetime-local"
                    value={form.startTime}
                    onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">End Time *</label>
                  <input
                    type="datetime-local"
                    value={form.endTime}
                    onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                  <select
                    value={form.meetingType}
                    onChange={e => setForm(f => ({ ...f, meetingType: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="video">Video Call</option>
                    <option value="in-person">In Person</option>
                    <option value="phone">Phone Call</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Invite Attendees</label>
                  <select
                    multiple
                    value={form.attendeeIds}
                    onChange={e => setForm(f => ({
                      ...f,
                      attendeeIds: Array.from(e.target.selectedOptions, o => o.value)
                    }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 h-20"
                  >
                    {users.filter(u => (u._id || u.id) !== (user?._id || user?.id)).map(u => (
                      <option key={u._id || u.id} value={u._id || u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-400 mt-1">Hold Ctrl/Cmd to select multiple</p>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                  <textarea
                    value={form.notes}
                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    rows={2}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500"
                    placeholder="Agenda, preparation notes..."
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="flex-1 border border-gray-300 text-gray-700 py-2 rounded-xl text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-primary-600 text-white py-2 rounded-xl text-sm font-medium hover:bg-primary-700 disabled:opacity-50"
                >
                  {isSubmitting ? 'Scheduling...' : 'Schedule Meeting'}
                </button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}

      {/* Upcoming Meetings */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Upcoming ({upcoming.length})</h2>
        {upcoming.length === 0 ? (
          <Card>
            <CardBody className="text-center py-10 text-gray-400">
              <Calendar size={36} className="mx-auto mb-2 opacity-30" />
              <p>No upcoming meetings. Schedule one!</p>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            {upcoming.map(meeting => {
              const isOrganizer = (meeting.organizer as any)?._id === (user?._id || user?.id) ||
                                  (meeting.organizer as any)?.id === user?.id;
              const isPending = meeting.status === 'pending';
              const canJoin = meeting.status === 'accepted' && meeting.meetingType === 'video';

              return (
                <Card key={meeting._id || meeting.id}>
                  <CardBody className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="w-10 h-10 bg-primary-100 rounded-xl flex items-center justify-center flex-shrink-0">
                          {meeting.meetingType === 'video' ? <Video size={18} className="text-primary-600" /> :
                           meeting.meetingType === 'in-person' ? <MapPin size={18} className="text-primary-600" /> :
                           <Clock size={18} className="text-primary-600" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-gray-900 truncate">{meeting.title}</p>
                            <Badge variant={statusColor[meeting.status] || 'default'} size="sm">
                              {meeting.status}
                            </Badge>
                          </div>
                          <p className="text-sm text-gray-500 mt-0.5">
                            <Clock size={12} className="inline mr-1" />
                            {new Date(meeting.startTime).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                            {' '}·{' '}
                            {new Date(meeting.startTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                            {' – '}
                            {new Date(meeting.endTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                          </p>
                          {meeting.attendees?.length > 0 && (
                            <div className="flex items-center gap-1 mt-1">
                              <Users size={12} className="text-gray-400" />
                              <span className="text-xs text-gray-400">
                                {meeting.attendees.map((a: any) => a.name).join(', ')}
                              </span>
                            </div>
                          )}
                          {meeting.notes && (
                            <p className="text-xs text-gray-400 mt-1 truncate">{meeting.notes}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        {canJoin && (
                          <button
                            onClick={() => joinVideo(meeting.roomId!)}
                            className="flex items-center gap-1.5 bg-green-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-green-700"
                          >
                            <Video size={13} /> Join
                          </button>
                        )}
                        {!isOrganizer && isPending && (
                          <>
                            <button
                              onClick={() => handleAccept(meeting._id || meeting.id)}
                              className="flex items-center gap-1 bg-green-100 text-green-700 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-green-200"
                            >
                              <Check size={13} /> Accept
                            </button>
                            <button
                              onClick={() => handleReject(meeting._id || meeting.id)}
                              className="flex items-center gap-1 bg-red-100 text-red-700 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-red-200"
                            >
                              <X size={13} /> Reject
                            </button>
                          </>
                        )}
                        {isOrganizer && meeting.status !== 'cancelled' && (
                          <button
                            onClick={() => handleCancel(meeting._id || meeting.id)}
                            className="text-xs text-gray-400 hover:text-red-500 px-2 py-1.5 rounded-lg hover:bg-red-50"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Past Meetings */}
      {past.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-3 text-gray-500">Past ({past.length})</h2>
          <div className="space-y-2 opacity-70">
            {past.slice(0, 5).map(meeting => (
              <Card key={meeting._id || meeting.id}>
                <CardBody className="p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-700">{meeting.title}</p>
                      <p className="text-xs text-gray-400">
                        {new Date(meeting.startTime).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge variant={statusColor[meeting.status] || 'default'} size="sm">
                      {meeting.status}
                    </Badge>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
