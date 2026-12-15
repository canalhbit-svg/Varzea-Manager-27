import React, { useMemo, useState } from 'react';
import { Newspaper, Mic, Tv, Heart, MessageSquare, Send } from 'lucide-react';
import type { MediaType, RoomState } from '../../shared/types';
import { ClubCrest } from './ClubCrest';

interface MediaSocialViewProps {
  room: RoomState;
  managerId: string;
  myClubId: string | null;
  onPostSocial: (text: string) => void;
  onLikePost: (postId: string) => void;
  onReplyPost: (postId: string, text: string) => void;
}

export const MediaSocialView: React.FC<MediaSocialViewProps> = ({
  room,
  managerId,
  myClubId,
  onPostSocial,
  onLikePost,
  onReplyPost,
}) => {
  const [countryFilter, setCountryFilter] = useState<string>('TODOS');
  const [typeFilter, setTypeFilter] = useState<'TODOS' | MediaType>('TODOS');
  const [socialFilter, setSocialFilter] = useState<'TODOS' | 'MEU_CLUBE'>('TODOS');
  const [newPostText, setNewPostText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const countries = useMemo(() => {
    const set = new Set<string>();
    for (const m of room.mediaFeed) set.add(m.country);
    return Array.from(set);
  }, [room.mediaFeed]);

  const filteredMedia = useMemo(() => {
    return room.mediaFeed.filter((m) => {
      if (countryFilter !== 'TODOS' && m.country !== countryFilter) return false;
      if (typeFilter !== 'TODOS' && m.mediaType !== typeFilter) return false;
      return true;
    });
  }, [room.mediaFeed, countryFilter, typeFilter]);

  const filteredSocial = useMemo(() => {
    if (socialFilter === 'MEU_CLUBE' && myClubId) {
      return room.socialPosts.filter((p) => p.clubId === myClubId);
    }
    return room.socialPosts;
  }, [room.socialPosts, socialFilter, myClubId]);

  const handlePublishPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostText.trim()) return;
    onPostSocial(newPostText);
    setNewPostText('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: Newspapers, TV & Famous Podcasts */}
      <div className="xl:col-span-7 space-y-4">
        <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Jornais, TV &amp; Podcasts do Mundo
              </h2>
              <p className="text-xs text-slate-400">
                Cobertura dos principais veículos de cada país sobre jogos, mercado e bastidores.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                className="bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
              >
                <option value="TODOS">Todos os Países</option>
                {countries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'TODOS' | MediaType)}
                className="bg-[#0B1117] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
              >
                <option value="TODOS">Todos Formatos</option>
                <option value="JORNAL">Jornais &amp; Portais</option>
                <option value="PODCAST">Podcasts</option>
                <option value="TV_ESPORTE">TV Esportiva</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 max-h-[720px] overflow-y-auto pr-1">
            {filteredMedia.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Nenhuma matéria encontrada com os filtros atuais.
              </p>
            ) : (
              filteredMedia.map((art) => {
                const Icon =
                  art.mediaType === 'PODCAST'
                    ? Mic
                    : art.mediaType === 'TV_ESPORTE'
                      ? Tv
                      : Newspaper;
                const accent =
                  art.mediaType === 'PODCAST'
                    ? 'text-amber-400'
                    : art.mediaType === 'TV_ESPORTE'
                      ? 'text-sky-400'
                      : 'text-emerald-400';

                return (
                  <article
                    key={art.id}
                    className="bg-[#0B1117] border border-slate-800 rounded-xl p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className={`font-semibold flex items-center gap-1.5 ${accent}`}>
                        <Icon className="w-3.5 h-3.5" />
                        {art.outletName}
                      </span>
                      <span className="text-slate-500">
                        {art.country} · {art.tags.join(' · ')}
                      </span>
                    </div>

                    <h3 className="font-semibold text-sm text-white leading-snug">
                      {art.headline}
                    </h3>

                    {art.mediaType === 'PODCAST' && art.podcastHost && (
                      <div className="text-[11px] text-amber-300/90">
                        Apresentação: {art.podcastHost}
                        {art.podcastDuration ? ` · ${art.podcastDuration}` : ''}
                      </div>
                    )}

                    <p className="text-xs text-slate-400 leading-relaxed">{art.summary}</p>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right: Club Social Media & Interactive Fan Replies */}
      <div className="xl:col-span-5 space-y-4">
        <div className="bg-[#131C26] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Rede Social da Torcida
              </h2>
              <p className="text-xs text-slate-400">
                Reações em tempo real dos torcedores. Interaja para engajar vestiário e diretoria.
              </p>
            </div>
            {myClubId && (
              <div className="flex items-center p-0.5 bg-[#0B1117] border border-slate-800 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setSocialFilter('TODOS')}
                  className={`px-2.5 py-1 rounded-md ${
                    socialFilter === 'TODOS' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Geral
                </button>
                <button
                  type="button"
                  onClick={() => setSocialFilter('MEU_CLUBE')}
                  className={`px-2.5 py-1 rounded-md ${
                    socialFilter === 'MEU_CLUBE' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Meu Clube
                </button>
              </div>
            )}
          </div>

          {myClubId && (
            <form onSubmit={handlePublishPost} className="space-y-2">
              <textarea
                rows={2}
                value={newPostText}
                onChange={(e) => setNewPostText(e.target.value)}
                maxLength={240}
                placeholder="Publique um recado oficial para a torcida (ex: foco na vitória, pedido de apoio)..."
                className="w-full bg-[#0B1117] border border-slate-700 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-white outline-none resize-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!newPostText.trim()}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Publicar no Perfil Oficial
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
            {filteredSocial.map((post) => {
              const club = room.clubs[post.clubId];
              const liked = post.likedByManagerIds.includes(managerId);
              const draft = replyDrafts[post.id] ?? '';

              return (
                <div
                  key={post.id}
                  className="bg-[#0B1117] border border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {club && (
                        <ClubCrest
                          shortName={club.shortName}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          crestUrl={club.crestUrl}
                          name={club.name}
                          size="sm"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-white truncate">
                          {post.authorName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {post.authorHandle} · {post.category}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLikePost(post.id)}
                      className={`flex items-center gap-1 text-xs font-mono-num transition-colors ${
                        liked ? 'text-rose-400' : 'text-slate-400 hover:text-rose-300'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                      {post.likes}
                    </button>
                  </div>

                  <p className="text-xs text-slate-200 leading-relaxed">{post.text}</p>

                  {post.replies.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-800/80">
                      {post.replies.map((rep) => (
                        <div key={rep.id} className="text-[11px] leading-relaxed pl-2">
                          <span
                            className={`font-semibold ${
                              rep.isManager
                                ? 'text-emerald-400'
                                : rep.sentiment === 'CORNETA'
                                  ? 'text-rose-400'
                                  : rep.sentiment === 'EUFORICO'
                                    ? 'text-sky-400'
                                    : rep.sentiment === 'PREOCUPADO'
                                      ? 'text-amber-400'
                                      : 'text-slate-200'
                            }`}
                          >
                            {rep.authorName}
                          </span>{' '}
                          <span className="text-slate-500">{rep.authorHandle}:</span>{' '}
                          <span className="text-slate-300">{rep.text}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!draft.trim()) return;
                      onReplyPost(post.id, draft);
                      setReplyDrafts((prev) => ({ ...prev, [post.id]: '' }));
                    }}
                    className="flex items-center gap-2 pt-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      placeholder="Responder aos torcedores..."
                      className="flex-1 bg-[#131C26] border border-slate-800 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim()}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[11px] text-white"
                    >
                      Responder
                    </button>
                  </form>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
