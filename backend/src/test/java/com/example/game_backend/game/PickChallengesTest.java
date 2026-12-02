package com.example.game_backend.game;

import com.example.game_backend.entity.Challenge;
import com.example.game_backend.repository.ChallengeRepository;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Doors avoid challenges the players met recently while fresh ones of the wanted level are left. */
class PickChallengesTest {

    private static Challenge challenge(long id, String difficulty) throws Exception {
        Challenge c = new Challenge();
        Field f = Challenge.class.getDeclaredField("id");
        f.setAccessible(true);
        f.set(c, id);
        c.setTitle("C" + id);
        c.setDifficulty(difficulty);
        c.setPublished(true);
        return c;
    }

    private static GameService service(List<Challenge> all) {
        ChallengeRepository repo = mock(ChallengeRepository.class);
        when(repo.findByPublishedTrue()).thenReturn(new ArrayList<>(all));
        return new GameService(null, null, repo, null, null, null, null, null, null, null, 240, 20, 300, 1000);
    }

    private static List<Challenge> pool() throws Exception {
        List<Challenge> all = new ArrayList<>();
        for (long i = 1; i <= 6; i++) all.add(challenge(i, "EASY"));
        for (long i = 11; i <= 13; i++) all.add(challenge(i, "MEDIUM"));
        return all;
    }

    @RepeatedTest(20)
    void freshChallengesComeFirst() throws Exception {
        // rating 1500 -> EASY, EASY, EASY, MEDIUM; EASY 1-3 were met recently, so 4-6 must be picked
        List<Challenge> picked = service(pool()).pickChallenges(1500, Set.of(1L, 2L, 3L, 11L, 12L));
        Set<Long> easy = new HashSet<>();
        for (int i = 0; i < 3; i++) easy.add(picked.get(i).getId());
        assertEquals(Set.of(4L, 5L, 6L), easy);
        assertEquals(13L, picked.get(3).getId());
    }

    @Test
    void recentOnesAreStillUsedWhenNothingFreshIsLeft() throws Exception {
        Set<Long> everything = Set.of(1L, 2L, 3L, 4L, 5L, 6L, 11L, 12L, 13L);
        List<Challenge> picked = service(pool()).pickChallenges(1500, everything);
        assertEquals(4, picked.size());
        assertEquals(4, new HashSet<>(picked).size(), "no challenge twice in one match");
        assertTrue(picked.stream().limit(3).allMatch(c -> c.getDifficulty().equals("EASY")));
    }
}
